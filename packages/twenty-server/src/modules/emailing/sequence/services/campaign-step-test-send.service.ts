import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import {
  type CampaignSendEmailStep,
  EmailOperation,
  FieldActorSource,
  MessageChannelType,
} from 'twenty-shared/types';
import {
  convertEmailBodyInputToEmailDocument,
  convertWorkflowEmailBodyToBodyTemplate,
  isDefined,
} from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { EmailGroupAccessService } from 'src/engine/core-modules/emailing-domain/services/email-group-access.service';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import {
  EmailingDomainException,
  EmailingDomainExceptionCode,
} from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';
import { countDeliveredRecipients } from 'src/engine/core-modules/emailing-domain/utils/count-delivered-recipients.util';
import { ThrottlerService } from 'src/engine/core-modules/throttler/throttler.service';
import { EmailComposerService } from 'src/engine/core-modules/tool/tools/email-tool/email-composer.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { CommunicationRotationService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation.service';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { CampaignSequenceLifecycleService } from 'src/modules/emailing/sequence/services/campaign-sequence-lifecycle.service';
import { CampaignVariableService } from 'src/modules/emailing/services/campaign-variable.service';
import { EmailBillingService } from 'src/modules/emailing/services/email-billing.service';
import { EmailingDomainSenderService } from 'src/modules/emailing/services/emailing-domain-sender.service';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';
import { renderCampaignEmail } from 'src/modules/emailing/utils/render-campaign-email.util';
import { SendEmailService } from 'src/modules/messaging/message-outbound-manager/services/send-email.service';

const TEST_SEND_THROTTLE = { maxRequests: 10, windowMs: 24 * 60 * 60 * 1000 };

type TestSender =
  | { type: 'EMAIL_GROUP'; fromAddress: string; messageChannelId?: string }
  | { type: 'CONNECTED_ACCOUNT'; connectedAccountId: string };

@Injectable()
export class CampaignStepTestSendService {
  private readonly logger = new Logger(CampaignStepTestSendService.name);

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly lifecycleService: CampaignSequenceLifecycleService,
    private readonly campaignVariableService: CampaignVariableService,
    private readonly emailBillingService: EmailBillingService,
    private readonly emailingDomainSenderService: EmailingDomainSenderService,
    private readonly emailComposerService: EmailComposerService,
    private readonly sendEmailService: SendEmailService,
    private readonly throttlerService: ThrottlerService,
    private readonly twentyConfigService: TwentyConfigService,
    private readonly emailGroupAccessService: EmailGroupAccessService,
    @Optional()
    private readonly communicationRotationService?: CommunicationRotationService,
  ) {}

  async sendStepTest({
    workspaceId,
    userWorkspaceId,
    campaignId,
    stepId,
    toAddress,
    subject,
    body,
  }: {
    workspaceId: string;
    userWorkspaceId: string | undefined;
    campaignId: string;
    stepId: string;
    toAddress: string;
    // Unsaved editor content, so a test never waits on the debounced step save.
    subject?: string;
    body?: string;
  }): Promise<{ messageId: string | null }> {
    const step = await this.findEmailStepOrThrow({
      workspaceId,
      campaignId,
      stepId,
    });
    const subjectTemplate = isNonEmptyString(subject)
      ? subject
      : step.settings.subject;
    const bodyTemplate = isDefined(body)
      ? convertWorkflowEmailBodyToBodyTemplate(body)
      : step.settings.bodyTemplate;

    if (!isNonEmptyString(subjectTemplate) || !isNonEmptyString(bodyTemplate)) {
      throw new EmailingDomainException(
        `Step ${stepId} needs a subject and a body before a test send`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        {
          userFriendlyMessage: msg`Add a subject and a body to this email before sending a test.`,
        },
      );
    }

    const resolvedSender = await this.resolveSenderOrThrow({
      workspaceId,
      userWorkspaceId,
      step,
    });

    const spenders = { userWorkspaceId };
    const sender =
      resolvedSender.type === 'EMAIL_GROUP'
        ? {
            ...resolvedSender,
            messageChannel: await this.validateEmailGroupSendOrThrow({
              workspaceId,
              spenders,
              fromAddress: resolvedSender.fromAddress,
            }),
          }
        : resolvedSender;

    await this.throttlerService.tokenBucketThrottleOrThrow(
      `message-campaign-test-send:throttler:${workspaceId}`,
      1,
      TEST_SEND_THROTTLE.maxRequests,
      TEST_SEND_THROTTLE.windowMs,
    );

    const [personVariables, senderVariables] = await Promise.all([
      this.campaignVariableService.buildVariablesForPerson(workspaceId, null),
      this.campaignVariableService.buildSenderVariables({
        workspaceId,
        messageChannelId:
          sender.type === 'EMAIL_GROUP' ? sender.messageChannelId : undefined,
        connectedAccountId:
          sender.type === 'CONNECTED_ACCOUNT'
            ? sender.connectedAccountId
            : undefined,
      }),
    ]);
    const rendered = await renderCampaignEmail({
      subjectTemplate,
      bodyTemplate,
      variables: { ...personVariables, ...senderVariables },
    });

    if (sender.type === 'CONNECTED_ACCOUNT') {
      return this.sendViaConnectedAccount({
        workspaceId,
        connectedAccountId: sender.connectedAccountId,
        toAddress,
        rendered,
      });
    }

    const result = await this.emailingDomainSenderService.sendEmail(
      workspaceId,
      sender.messageChannel.id,
      {
        from: sender.fromAddress,
        to: [toAddress],
        subject: rendered.subject,
        text: rendered.plainText,
        html: rendered.html,
        sendKind: 'MARKETING',
        unsubscribeTopicId: step.settings.unsubscribeTopicId ?? undefined,
      },
    );

    // The provider already accepted the mail, so a billing failure must not invite a resend.
    await this.emailBillingService
      .billSentEmails({
        workspaceId,
        spenders,
        sentEmailCount: countDeliveredRecipients(result.deliveredRecipients),
      })
      .catch((error) => {
        this.logger.error(
          `Workspace ${workspaceId} sent test email ${result.messageId} but failed to bill it: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });

    return { messageId: result.messageId };
  }

  private async validateEmailGroupSendOrThrow({
    workspaceId,
    spenders,
    fromAddress,
  }: {
    workspaceId: string;
    spenders: { userWorkspaceId: string | undefined };
    fromAddress: string;
  }): Promise<MessageChannelEntity> {
    this.emailGroupAccessService.validateEmailGroupAccessOrThrow();

    await this.emailBillingService.validateEmailSendOrThrow({
      workspaceId,
      spenders,
    });

    return this.findSendReadyEmailGroupChannelOrThrow({
      workspaceId,
      fromAddress,
    });
  }

  private async findEmailStepOrThrow({
    workspaceId,
    campaignId,
    stepId,
  }: {
    workspaceId: string;
    campaignId: string;
    stepId: string;
  }): Promise<CampaignSendEmailStep> {
    const campaign = await this.workspaceOrmManager.executeInWorkspaceContext(
      () =>
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity)
          .findOneBy({ id: campaignId }),
      buildSystemAuthContext(workspaceId),
    );

    if (!isDefined(campaign)) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} not found`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_FOUND,
      );
    }

    const sequence = await this.lifecycleService.resolveLiveSequence({
      workspaceId,
      campaign,
    });
    const step = sequence?.steps.find(({ id }) => id === stepId);

    if (!isDefined(step) || step.type !== 'SEND_EMAIL') {
      throw new EmailingDomainException(
        `Step ${stepId} is not an email step of campaign ${campaignId}`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        {
          userFriendlyMessage: msg`Test sends are only available for email steps.`,
        },
      );
    }

    return step;
  }

  private async resolveSenderOrThrow({
    workspaceId,
    userWorkspaceId,
    step,
  }: {
    workspaceId: string;
    userWorkspaceId: string | undefined;
    step: CampaignSendEmailStep;
  }): Promise<TestSender> {
    const { senderType, rotationGroupId, connectedAccountId, fromAddress } =
      step.settings;

    if (senderType === 'ROTATION_GROUP' || isNonEmptyString(rotationGroupId)) {
      return this.resolveRotationSenderOrThrow({
        workspaceId,
        rotationGroupId: rotationGroupId ?? '',
      });
    }

    if (
      senderType === 'CONNECTED_ACCOUNT' &&
      isNonEmptyString(connectedAccountId)
    ) {
      await this.lifecycleService.assertConnectedAccountsUsableByCallerOrThrow({
        workspaceId,
        userWorkspaceId,
        connectedAccountIds: [connectedAccountId],
      });

      return { type: 'CONNECTED_ACCOUNT', connectedAccountId };
    }

    if (senderType === 'EMAIL_GROUP' && isNonEmptyString(fromAddress)) {
      return { type: 'EMAIL_GROUP', fromAddress };
    }

    throw new EmailingDomainException(
      `Step ${step.id} has no sender`,
      EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
      {
        userFriendlyMessage: msg`Choose a sender for this email before sending a test.`,
      },
    );
  }

  // Picks the sender the next real send would use, without reserving it.
  private async resolveRotationSenderOrThrow({
    workspaceId,
    rotationGroupId,
  }: {
    workspaceId: string;
    rotationGroupId: string;
  }): Promise<TestSender> {
    const picks = isNonEmptyString(rotationGroupId)
      ? await this.communicationRotationService?.simulateNextPicks({
          workspaceId,
          rotationGroupId,
          count: 1,
        })
      : undefined;
    const pick = picks?.nextPicks[0];
    const channel = isDefined(pick)
      ? await this.messageChannelRepository.findOne({
          where: { id: pick.messageChannelId, workspaceId },
          relations: { connectedAccount: true },
        })
      : null;

    if (!isDefined(channel) || !isDefined(channel.connectedAccount)) {
      throw new EmailingDomainException(
        `Rotation group ${rotationGroupId} has no healthy sender`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        {
          userFriendlyMessage: msg`This email's rotation group has no healthy sender right now.`,
        },
      );
    }

    if (channel.type === MessageChannelType.EMAIL_GROUP) {
      return {
        type: 'EMAIL_GROUP',
        fromAddress: channel.connectedAccount.handle,
        messageChannelId: channel.id,
      };
    }

    return {
      type: 'CONNECTED_ACCOUNT',
      connectedAccountId: channel.connectedAccount.id,
    };
  }

  private async sendViaConnectedAccount({
    workspaceId,
    connectedAccountId,
    toAddress,
    rendered,
  }: {
    workspaceId: string;
    connectedAccountId: string;
    toAddress: string;
    rendered: Awaited<ReturnType<typeof renderCampaignEmail>>;
  }): Promise<{ messageId: string | null }> {
    const composed = await this.emailComposerService.composeEmail({
      parameters: {
        connectedAccountId,
        recipients: { to: toAddress },
        subject: rendered.subject,
        body: convertEmailBodyInputToEmailDocument({
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: rendered.plainText
                ? [{ type: 'text', text: rendered.plainText }]
                : [],
            },
          ],
        }),
      },
      context: {
        workspaceId,
        actorMetadata: {
          source: FieldActorSource.WORKFLOW,
          name: 'Campaign test',
          workspaceMemberId: null,
          context: {},
        },
      },
      operation: EmailOperation.SEND,
    });

    if (!composed.success) {
      throw new EmailingDomainException(
        `Could not compose a test email from connected account ${connectedAccountId}`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        {
          userFriendlyMessage: msg`The sender's email account could not send this test. Check it under Settings → Accounts.`,
        },
      );
    }

    // A test must not show up in anyone's inbox timeline.
    await this.sendEmailService.sendComposedEmail({
      ...composed.data,
      sanitizedHtmlBody: rendered.html || composed.data.sanitizedHtmlBody,
      plainTextBody: rendered.plainText || composed.data.plainTextBody,
      shouldPersistMessage: false,
    });

    return { messageId: null };
  }

  private async findSendReadyEmailGroupChannelOrThrow({
    workspaceId,
    fromAddress,
  }: {
    workspaceId: string;
    fromAddress: string;
  }): Promise<MessageChannelEntity> {
    const normalizedFrom = fromAddress.trim().toLowerCase();
    const channels = await this.messageChannelRepository.find({
      where: { workspaceId, type: MessageChannelType.EMAIL_GROUP },
      relations: { connectedAccount: true },
    });
    const channel = channels.find(
      (candidate) =>
        isDefined(candidate.connectedAccount) &&
        candidate.connectedAccount.handle.trim().toLowerCase() ===
          normalizedFrom,
    );

    if (!isDefined(channel) || !isDefined(channel.connectedAccount)) {
      throw new EmailingDomainException(
        `No communication email channel matches the from address ${fromAddress}`,
        EmailingDomainExceptionCode.EMAILING_DOMAIN_NOT_VERIFIED,
        {
          userFriendlyMessage: msg`No communication email channel is configured for ${fromAddress}. Add it under Settings → Communications.`,
        },
      );
    }

    const isLogDriver =
      this.twentyConfigService.get('EMAILING_DOMAIN_DRIVER') ===
      EmailingDomainDriver.LOG;

    if (
      !isLogDriver &&
      !isDefined(channel.connectedAccount.connectionParameters?.SMTP)
    ) {
      throw new EmailingDomainException(
        `Communication email channel ${fromAddress} does not have SMTP configured`,
        EmailingDomainExceptionCode.EMAILING_DOMAIN_NOT_VERIFIED,
        {
          userFriendlyMessage: msg`Configure SMTP settings for ${fromAddress} under Settings → Communications before sending campaigns.`,
        },
      );
    }

    return channel;
  }
}
