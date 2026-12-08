import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { type APP_LOCALES, SOURCE_LOCALE } from 'twenty-shared/translations';
import {
  ConnectedAccountProvider,
  MessageCampaignStatus,
  MessageChannelType,
} from 'twenty-shared/types';
import {
  extractLinkedInChannelIdFromCampaignFromAddress,
  isDefined,
  isLinkedInCampaignFromAddress,
} from 'twenty-shared/utils';
import { Repository } from 'typeorm';
import { z } from 'zod';

import { CAMPAIGN_SEND_RETRY_BACKOFF } from 'src/engine/core-modules/emailing-domain/constants/campaign-send-retry-backoff.constant';
import { CAMPAIGN_SEND_RETRY_LIMIT } from 'src/engine/core-modules/emailing-domain/constants/campaign-send-retry-limit.constant';
import { MATERIALIZE_CAMPAIGN_JOB } from 'src/engine/core-modules/emailing-domain/constants/campaign.constant';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import { type EmailingDomainSendEmailResult } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-result.type';
import { type PreviewMessageCampaignSendOutputDTO } from 'src/engine/core-modules/emailing-domain/dtos/preview-message-campaign-send-output.dto';
import {
  EmailingDomainException,
  EmailingDomainExceptionCode,
} from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';
import { type MaterializeCampaignJobData } from 'src/engine/core-modules/emailing-domain/types/materialize-campaign-job-data.type';
import { countDeliveredRecipients } from 'src/engine/core-modules/emailing-domain/utils/count-delivered-recipients.util';
import { I18nService } from 'src/engine/core-modules/i18n/i18n.service';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ThrottlerService } from 'src/engine/core-modules/throttler/throttler.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { type UsageSpenders } from 'src/engine/core-modules/usage/types/usage-spenders.type';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { RolePermissionsService } from 'src/engine/permissions/role-permissions.service';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { CampaignVariableService } from 'src/modules/emailing/services/campaign-variable.service';
import { EmailBillingService } from 'src/modules/emailing/services/email-billing.service';
import { buildCampaignHasSequenceException } from 'src/modules/emailing/utils/build-campaign-has-sequence-exception.util';
import { buildCampaignNotSendableExceptions } from 'src/modules/emailing/utils/build-campaign-not-sendable-exceptions.util';
import { buildCampaignSendRefusalException } from 'src/modules/emailing/utils/build-campaign-send-refusal-exception.util';
import { EmailingDomainSenderService } from 'src/modules/emailing/services/emailing-domain-sender.service';
import { MessageCampaignAudienceService } from 'src/modules/emailing/services/message-campaign-audience.service';
import { MessageCampaignLifecycleService } from 'src/modules/emailing/services/message-campaign-lifecycle.service';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';
import { type PreparedCampaignSend } from 'src/modules/emailing/types/prepared-campaign-send.type';
import { type SendCampaignResult } from 'src/modules/emailing/types/send-campaign-result.type';
import { collectCampaignVariableNamesFromTemplatesOrThrow } from 'src/modules/emailing/utils/collect-campaign-variable-names-from-templates-or-throw.util';
import { compileCampaignEmailContent } from 'src/modules/emailing/utils/compile-campaign-email-content.util';
import { renderCampaignEmail } from 'src/modules/emailing/utils/render-campaign-email.util';
import {
  sendableCampaignSchema,
  sendableLinkedInCampaignSchema,
} from 'src/modules/emailing/zod-schemas/sendable-campaign.zod-schema';

type SendableCampaign = z.infer<typeof sendableCampaignSchema>;

const TEST_SEND_THROTTLE = { maxRequests: 3, windowMs: 24 * 60 * 60 * 1000 };

@Injectable()
export class MessageCampaignService {
  private readonly logger = new Logger(MessageCampaignService.name);

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    @InjectMessageQueue(MessageQueue.campaignQueue)
    private readonly messageQueueService: MessageQueueService,
    private readonly emailingDomainSenderService: EmailingDomainSenderService,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly rolePermissionsService: RolePermissionsService,
    private readonly campaignVariableService: CampaignVariableService,
    private readonly messageCampaignAudienceService: MessageCampaignAudienceService,
    private readonly messageCampaignLifecycleService: MessageCampaignLifecycleService,
    private readonly throttlerService: ThrottlerService,
    private readonly emailBillingService: EmailBillingService,
    private readonly i18nService: I18nService,
    private readonly twentyConfigService: TwentyConfigService,
  ) {}

  async isLinkedInCampaign({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }): Promise<boolean> {
    const campaign = await this.workspaceOrmManager.executeInWorkspaceContext(
      () =>
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity)
          .findOne({
            where: { id: campaignId },
          }),
      buildSystemAuthContext(workspaceId),
    );

    return isLinkedInCampaignFromAddress(campaign?.fromAddress?.primaryEmail);
  }

  async send({
    workspaceId,
    userWorkspaceId,
    campaignId,
    expectedRecipientCount,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    campaignId: string;
    expectedRecipientCount?: number;
  }): Promise<SendCampaignResult> {
    const prepared = await this.prepareCampaignSendOrThrow({
      workspaceId,
      userWorkspaceId,
      campaignId,
      expectedRecipientCount,
    });

    return this.claimAndMaterializeOrThrow({
      workspaceId,
      userWorkspaceId,
      campaignId,
      prepared,
      from: prepared.expectedStatus,
      fromScheduledAt: prepared.expectedScheduledAt ?? undefined,
    });
  }

  async previewSend({
    workspaceId,
    userWorkspaceId,
    campaignId,
    scheduledAt,
    locale,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    campaignId: string;
    scheduledAt?: Date;
    locale?: keyof typeof APP_LOCALES;
  }): Promise<PreviewMessageCampaignSendOutputDTO> {
    const checkFailure = await this.checkCampaignSendOrThrow({
      workspaceId,
      userWorkspaceId,
      campaignId,
      requestedScheduledAt: scheduledAt,
    })
      .then(() => null)
      .catch((error) => {
        if (!(error instanceof EmailingDomainException)) {
          throw error;
        }

        return error;
      });

    const audience = await this.previewCampaignAudienceOrNull({
      workspaceId,
      campaignId,
    });

    const sendBlocker =
      checkFailure ??
      (audience?.sendable === 0
        ? new EmailingDomainException(
            `Campaign ${campaignId} has no sendable recipient`,
            EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
            {
              userFriendlyMessage: msg`No one on this list can receive the campaign.`,
            },
          )
        : null);

    const i18n = this.i18nService.getI18nInstance(locale ?? SOURCE_LOCALE);

    return {
      audience,
      blockers: isDefined(sendBlocker)
        ? [
            {
              code: sendBlocker.code,
              message: i18n._(sendBlocker.userFriendlyMessage),
            },
          ]
        : [],
    };
  }

  async prepareCampaignSendOrThrow({
    workspaceId,
    userWorkspaceId,
    campaignId,
    requestedScheduledAt,
    expectedRecipientCount,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    campaignId: string;
    requestedScheduledAt?: Date;
    expectedRecipientCount?: number;
  }): Promise<PreparedCampaignSend> {
    const roleIds =
      await this.rolePermissionsService.findUserWorkspaceRoleIdsOrThrow({
        workspaceId,
        userWorkspaceId,
      });

    const {
      status,
      scheduledAt: currentScheduledAt,
      messageChannel,
      sendableRecipients,
      audience,
    } = await this.checkCampaignSendOrThrow({
      workspaceId,
      userWorkspaceId,
      campaignId,
      requestedScheduledAt,
    });

    if (
      isDefined(expectedRecipientCount) &&
      sendableRecipients.length !== expectedRecipientCount
    ) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} would now reach ${sendableRecipients.length} recipient(s), not the ${expectedRecipientCount} that were approved`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
      );
    }

    return {
      roleIds,
      messageChannelId: messageChannel.id,
      sendableRecipients,
      audience,
      expectedStatus: status,
      expectedScheduledAt: currentScheduledAt ?? null,
    };
  }

  private async checkCampaignSendOrThrow({
    workspaceId,
    userWorkspaceId,
    campaignId,
    requestedScheduledAt,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    campaignId: string;
    requestedScheduledAt?: Date;
  }) {
    if (
      isDefined(requestedScheduledAt) &&
      requestedScheduledAt.getTime() <= Date.now()
    ) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} cannot be scheduled for ${requestedScheduledAt.toISOString()}, which is not in the future`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_SCHEDULE_NOT_IN_FUTURE,
      );
    }

    const { fromAddress, listId, unsubscribeTopicId, status, scheduledAt } =
      await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
        const { fromAddress, listId, unsubscribeTopicId, status, scheduledAt } =
          await this.findSendableCampaignOrThrow({
            workspaceId,
            campaignId,
          });

        return {
          fromAddress: fromAddress.primaryEmail,
          listId,
          unsubscribeTopicId,
          status,
          scheduledAt,
        };
      });

    const linkedInChannelId =
      extractLinkedInChannelIdFromCampaignFromAddress(fromAddress);
    const isLinkedIn = isDefined(linkedInChannelId);

    const messageChannel = isLinkedIn
      ? await this.findSendReadyLinkedInChannelOrThrow({
          workspaceId,
          messageChannelId: linkedInChannelId,
        })
      : await this.findSendReadyEmailGroupChannelOrThrow({
          workspaceId,
          fromAddress,
        });

    const { sendableRecipients, audience } =
      await this.messageCampaignAudienceService.resolveNormalizedAudience({
        workspaceId,
        listId,
        unsubscribeTopicId: unsubscribeTopicId ?? undefined,
        channelType: isLinkedIn ? 'linkedin' : 'email',
      });

    if (!isLinkedIn) {
      const sendRefusal = await this.emailBillingService.findEmailSendRefusal({
        workspaceId,
        spenders: { userWorkspaceId },
        emailCount: sendableRecipients.length,
      });

      if (sendableRecipients.length > 0 && isDefined(sendRefusal)) {
        throw buildCampaignSendRefusalException({
          campaignId,
          recipientCount: sendableRecipients.length,
          sendRefusal,
        });
      }
    }

    return {
      fromAddress,
      status,
      scheduledAt,
      messageChannel,
      sendableRecipients,
      audience,
    };
  }

  async claimAndMaterializeOrThrow({
    workspaceId,
    userWorkspaceId,
    campaignId,
    prepared,
    from,
    fromScheduledAt,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    campaignId: string;
    prepared: PreparedCampaignSend;
    from: MessageCampaignStatus;
    fromScheduledAt?: Date;
  }): Promise<SendCampaignResult> {
    const { roleIds, messageChannelId, sendableRecipients } = prepared;

    const claimed =
      await this.messageCampaignLifecycleService.transitionCampaignStatus({
        workspaceId,
        campaignId,
        roleIds,
        from,
        to: MessageCampaignStatus.SENDING,
        scheduledAt: null,
        fromScheduledAt,
      });

    if (!claimed) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} is no longer sendable from ${from}`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
      );
    }

    await this.messageQueueService
      .add<MaterializeCampaignJobData>(
        MATERIALIZE_CAMPAIGN_JOB,
        {
          workspaceId,
          campaignId,
          messageChannelId,
          userWorkspaceId,
          recipients: sendableRecipients,
        },
        {
          retryLimit: CAMPAIGN_SEND_RETRY_LIMIT,
          backoff: CAMPAIGN_SEND_RETRY_BACKOFF,
          workspaceId,
          isWorkspaceJob: true,
        },
      )
      .catch(async (error) => {
        await this.messageCampaignLifecycleService.transitionCampaignStatus({
          workspaceId,
          campaignId,
          roleIds,
          from: MessageCampaignStatus.SENDING,
          to: from,
          scheduledAt: fromScheduledAt ?? null,
        });

        throw error;
      });

    return {
      campaignId,
      queuedCount: sendableRecipients.length,
      audience: prepared.audience,
    };
  }

  async sendCampaignTest({
    workspaceId,
    userWorkspaceId,
    campaignId,
    toAddress,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    campaignId: string;
    toAddress: string;
  }): Promise<EmailingDomainSendEmailResult> {
    const campaign = await this.workspaceOrmManager.executeInWorkspaceContext(
      () =>
        this.workspaceOrmManager
          .getRepository(MessageCampaignWorkspaceEntity)
          .findOne({ where: { id: campaignId } }),
    );

    if (!isDefined(campaign)) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} not found`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_FOUND,
      );
    }

    if (isLinkedInCampaignFromAddress(campaign.fromAddress?.primaryEmail)) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} is a LinkedIn campaign and does not support email test sends`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        {
          userFriendlyMessage: msg`Test sends are only supported for email campaigns. LinkedIn campaigns send directly to contacts in your selected list.`,
        },
      );
    }

    if (
      !isNonEmptyString(campaign.fromAddress?.primaryEmail) ||
      !isNonEmptyString(campaign.subject) ||
      !isNonEmptyString(campaign.bodyTemplate)
    ) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} needs a from address, a subject and a body before a test send`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
      );
    }

    return this.sendTest({
      workspaceId,
      spenders: { userWorkspaceId },
      toAddress,
      subject: campaign.subject,
      html: campaign.bodyTemplate,
      fromAddress: campaign.fromAddress.primaryEmail,
      unsubscribeTopicId: campaign.unsubscribeTopicId ?? undefined,
    });
  }

  async sendTest({
    workspaceId,
    spenders,
    toAddress,
    subject,
    html,
    fromAddress,
    unsubscribeTopicId,
  }: {
    workspaceId: string;
    spenders: UsageSpenders;
    toAddress: string;
    subject: string;
    html: string;
    fromAddress: string;
    unsubscribeTopicId?: string;
  }): Promise<EmailingDomainSendEmailResult> {
    await this.emailBillingService.validateEmailSendOrThrow({
      workspaceId,
      spenders,
    });

    const messageChannel = await this.findSendReadyEmailGroupChannelOrThrow({
      workspaceId,
      fromAddress,
    });

    await this.campaignVariableService.assertKnownVariables(
      workspaceId,
      collectCampaignVariableNamesFromTemplatesOrThrow({
        subject,
        bodyTemplate: html,
      }),
    );

    const variables =
      await this.campaignVariableService.buildVariablesForPerson(
        workspaceId,
        null,
      );
    const rendered = await renderCampaignEmail({
      subjectTemplate: subject,
      bodyTemplate: html,
      variables,
    });

    await this.throttlerService.tokenBucketThrottleOrThrow(
      `message-campaign-test-send:throttler:${workspaceId}`,
      1,
      TEST_SEND_THROTTLE.maxRequests,
      TEST_SEND_THROTTLE.windowMs,
    );

    const result = await this.emailingDomainSenderService.sendEmail(
      workspaceId,
      messageChannel.id,
      {
        from: fromAddress,
        to: [toAddress],
        subject: rendered.subject,
        text: rendered.plainText,
        html: rendered.html,
        sendKind: 'MARKETING',
        unsubscribeTopicId,
      },
    );

    await this.billAcceptedSend({ workspaceId, spenders, result });

    return result;
  }

  // The provider already accepted the mail, so a billing failure must not invite a resend
  private async billAcceptedSend({
    workspaceId,
    spenders,
    result,
  }: {
    workspaceId: string;
    spenders: UsageSpenders;
    result: Pick<
      EmailingDomainSendEmailResult,
      'messageId' | 'deliveredRecipients'
    >;
  }): Promise<void> {
    await this.emailBillingService
      .billSentEmails({
        workspaceId,
        spenders,
        sentEmailCount: countDeliveredRecipients(result.deliveredRecipients),
      })
      .catch((error) => {
        this.logger.error(
          `Workspace ${workspaceId} sent email ${result.messageId} but failed to bill it, so this send is unbilled: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
  }

  private async findSendReadyLinkedInChannelOrThrow({
    workspaceId,
    messageChannelId,
  }: {
    workspaceId: string;
    messageChannelId: string;
  }): Promise<MessageChannelEntity> {
    const channel = await this.messageChannelRepository.findOne({
      where: {
        id: messageChannelId,
        workspaceId,
        type: MessageChannelType.APP,
      },
      relations: { connectedAccount: true },
    });

    if (
      !isDefined(channel) ||
      !isDefined(channel.connectedAccount) ||
      channel.connectedAccount.provider !== ConnectedAccountProvider.LINKEDIN
    ) {
      throw new EmailingDomainException(
        `No LinkedIn channel matches ${messageChannelId}`,
        EmailingDomainExceptionCode.EMAILING_DOMAIN_NOT_VERIFIED,
        {
          userFriendlyMessage: msg`The selected LinkedIn account is no longer connected. Pick an active LinkedIn channel or reconnect it under Settings → Communications.`,
        },
      );
    }

    if (
      !channel.isSyncEnabled ||
      isDefined(channel.connectedAccount.authFailedAt)
    ) {
      throw new EmailingDomainException(
        `LinkedIn channel ${messageChannelId} is paused or needs reconnection`,
        EmailingDomainExceptionCode.EMAILING_DOMAIN_NOT_VERIFIED,
        {
          userFriendlyMessage: msg`This LinkedIn account is paused or requires reconnection under Settings → Communications before sending campaigns.`,
        },
      );
    }

    return channel;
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
      where: {
        workspaceId,
        type: MessageChannelType.EMAIL_GROUP,
      },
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

  private async previewCampaignAudienceOrNull({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }) {
    const campaign = await this.workspaceOrmManager.executeInWorkspaceContext(
      () =>
        this.workspaceOrmManager
          .getRepository(MessageCampaignWorkspaceEntity)
          .findOne({ where: { id: campaignId }, relations: { list: true } }),
    );

    if (
      !isDefined(campaign) ||
      !isDefined(campaign.list) ||
      isDefined(campaign.list.deletedAt)
    ) {
      return null;
    }

    return this.messageCampaignAudienceService.previewAudience({
      workspaceId,
      listId: campaign.list.id,
      unsubscribeTopicId: campaign.unsubscribeTopicId ?? undefined,
      channelType: isLinkedInCampaignFromAddress(
        campaign.fromAddress?.primaryEmail,
      )
        ? 'linkedin'
        : 'email',
    });
  }

  private async findSendableCampaignOrThrow({
    workspaceId,
    campaignId,
  }: {
    workspaceId: string;
    campaignId: string;
  }): Promise<SendableCampaign> {
    const campaignRepository = this.workspaceOrmManager.getRepository(
      MessageCampaignWorkspaceEntity,
    );

    const campaign = await campaignRepository.findOne({
      where: { id: campaignId },
      relations: { list: true },
    });

    if (!isDefined(campaign)) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} not found`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_FOUND,
      );
    }

    if (isDefined(campaign.coreWorkflowId)) {
      throw buildCampaignHasSequenceException(campaignId);
    }

    const isListInTrash =
      isDefined(campaign.listId) &&
      (!isDefined(campaign.list) || isDefined(campaign.list.deletedAt));

    if (isListInTrash) {
      throw new EmailingDomainException(
        `Campaign ${campaignId} is not sendable: list ${campaign.listId} is in the trash`,
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        {
          userFriendlyMessage: msg`This campaign's list is in the trash. Restore it or pick another list in the To field.`,
        },
      );
    }

    const isLinkedIn = isLinkedInCampaignFromAddress(
      campaign.fromAddress?.primaryEmail,
    );

    if (isLinkedIn) {
      const sendableLinkedInCampaign =
        sendableLinkedInCampaignSchema.safeParse(campaign);

      if (!sendableLinkedInCampaign.success) {
        const [firstNotSendableException] = buildCampaignNotSendableExceptions({
          campaignId,
          issues: sendableLinkedInCampaign.error.issues,
        });

        throw firstNotSendableException;
      }

      let plainText = sendableLinkedInCampaign.data.bodyTemplate;

      try {
        const compiled = await compileCampaignEmailContent(plainText, null);

        plainText = compiled.plainText;
      } catch {
        // Plain text templates are allowed directly for LinkedIn campaigns
      }

      if (!isNonEmptyString(plainText.trim())) {
        throw new EmailingDomainException(
          `Campaign ${campaignId} has an empty body`,
          EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
          {
            userFriendlyMessage: msg`Add a message body to this campaign first.`,
          },
        );
      }

      await this.campaignVariableService.assertKnownVariables(
        workspaceId,
        collectCampaignVariableNamesFromTemplatesOrThrow({
          subject: sendableLinkedInCampaign.data.subject ?? '',
          bodyTemplate: sendableLinkedInCampaign.data.bodyTemplate,
        }),
      );

      return {
        ...sendableLinkedInCampaign.data,
        subject: sendableLinkedInCampaign.data.subject ?? '',
      };
    }

    const sendableCampaign = sendableCampaignSchema.safeParse(campaign);

    if (!sendableCampaign.success) {
      const [firstNotSendableException] = buildCampaignNotSendableExceptions({
        campaignId,
        issues: sendableCampaign.error.issues,
      });

      throw firstNotSendableException;
    }

    await this.campaignVariableService.assertKnownVariables(
      workspaceId,
      collectCampaignVariableNamesFromTemplatesOrThrow({
        subject: sendableCampaign.data.subject,
        bodyTemplate: sendableCampaign.data.bodyTemplate,
      }),
    );

    return sendableCampaign.data;
  }
}
