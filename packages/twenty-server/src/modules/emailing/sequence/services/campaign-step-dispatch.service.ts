import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { isNonEmptyString } from '@sniptt/guards';
import {
  type CampaignDeliveryChannel,
  type CampaignSendEmailStep,
  type CampaignSendLinkedInConnectionStep,
  type CampaignSendLinkedInDmStep,
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  EmailOperation,
  FieldActorSource,
  MessageChannelType,
  MessageParticipantRole,
} from 'twenty-shared/types';
import {
  convertEmailBodyInputToEmailDocument,
  isDefined,
} from 'twenty-shared/utils';
import { Repository } from 'typeorm';
import { v4, v5 as uuidv5 } from 'uuid';

import { CAMPAIGN_DELIVERY_CLAIM_TTL_MS } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-claim-ttl-ms.constant';
import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { CAMPAIGN_FAILURE_REASON } from 'src/engine/core-modules/emailing-domain/constants/campaign-failure-reason.constant';
import { CAMPAIGN_SKIP_REASON } from 'src/engine/core-modules/emailing-domain/constants/campaign-skip-reason.constant';
import { EmailComposerService } from 'src/engine/core-modules/tool/tools/email-tool/email-composer.service';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CAMPAIGN_STEP_DELIVERY_ID_NAMESPACE } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignScheduleWindowService } from 'src/modules/emailing/sequence/services/campaign-schedule-window.service';
import { CampaignSendSlotService } from 'src/modules/emailing/services/campaign-send-slot.service';
import { CampaignTrackingContentService } from 'src/modules/emailing/services/campaign-tracking-content.service';
import { CampaignVariableService } from 'src/modules/emailing/services/campaign-variable.service';
import { EmailBillingService } from 'src/modules/emailing/services/email-billing.service';
import { EmailingDomainSenderService } from 'src/modules/emailing/services/emailing-domain-sender.service';
import { MessageSuppressionService } from 'src/modules/emailing/services/message-suppression.service';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { type CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';
import { type MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';
import { buildCampaignThreadExternalId } from 'src/modules/emailing/utils/build-campaign-thread-external-id.util';
import { normalizeCampaignRecipientEmailAddress } from 'src/modules/emailing/utils/normalize-campaign-recipient-email-address.util';
import { renderCampaignEmail } from 'src/modules/emailing/utils/render-campaign-email.util';
import { renderCampaignTemplate } from 'src/modules/emailing/utils/render-campaign-template.util';
import { MessageDirection } from 'src/modules/messaging/common/enums/message-direction.enum';
import { MessageChannelMessageAssociationWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-channel-message-association.workspace-entity';
import { MessageParticipantWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-participant.workspace-entity';
import { MessageThreadWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-thread.workspace-entity';
import { MessageWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message.workspace-entity';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';
import { LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';
import {
  extractLinkedInVanitySlug,
  normalizeLinkedInProfileUrl,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';
import { SendEmailService } from 'src/modules/messaging/message-outbound-manager/services/send-email.service';
import { buildOutboundThreadingHeaders } from 'src/modules/messaging/message-outbound-manager/utils/build-outbound-threading-headers.util';
import { type PersonWorkspaceEntity } from 'src/modules/person/standard-objects/person.workspace-entity';

export type CampaignStepDispatchResult =
  | {
      outcome: 'SENT';
      deliveryId: string;
      messageId?: string | null;
      headerMessageId?: string | null;
      messageThreadId?: string | null;
    }
  | {
      outcome: 'SKIPPED';
      deliveryId: string;
      reason: string;
      continueSequence: boolean;
    }
  | {
      outcome: 'DEFER';
      retryAt: Date;
      reason: string;
    }
  | {
      outcome: 'FAILED';
      deliveryId: string;
      error: string;
    };

@Injectable()
export class CampaignStepDispatchService {
  private readonly logger = new Logger(CampaignStepDispatchService.name);

  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly twentyConfigService: TwentyConfigService,
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly campaignVariableService: CampaignVariableService,
    private readonly emailingDomainSenderService: EmailingDomainSenderService,
    private readonly emailBillingService: EmailBillingService,
    private readonly campaignSendSlotService: CampaignSendSlotService,
    private readonly campaignTrackingContentService: CampaignTrackingContentService,
    private readonly messageSuppressionService: MessageSuppressionService,
    private readonly emailComposerService: EmailComposerService,
    private readonly sendEmailService: SendEmailService,
    private readonly linkedInConnectionService: LinkedInConnectionService,
    private readonly linkedInMessageSendService: LinkedInMessageSendService,
    private readonly scheduleWindowService: CampaignScheduleWindowService,
  ) {}

  resolveSenderKey(
    step:
      | CampaignSendEmailStep
      | CampaignSendLinkedInConnectionStep
      | CampaignSendLinkedInDmStep,
  ): string {
    if (step.type === 'SEND_EMAIL') {
      if (step.settings.senderType === 'CONNECTED_ACCOUNT') {
        return `connected_account:${step.settings.connectedAccountId ?? 'unknown'}`;
      }

      return `email_group:${(step.settings.fromAddress ?? 'unknown').toLowerCase()}`;
    }

    return `linkedin_channel:${step.settings.messageChannelId ?? 'unknown'}`;
  }

  buildStepDeliveryId({
    campaignId,
    personId,
    stepId,
  }: {
    campaignId: string;
    personId: string;
    stepId: string;
  }): string {
    return uuidv5(
      `${campaignId}:${personId}:${stepId}`,
      CAMPAIGN_STEP_DELIVERY_ID_NAMESPACE,
    );
  }

  async dispatchSendEmailStep({
    workspaceId,
    campaign,
    enrollment,
    step,
    person,
    schedule,
  }: {
    workspaceId: string;
    campaign: MessageCampaignWorkspaceEntity;
    enrollment: CampaignEnrollmentWorkspaceEntity;
    step: CampaignSendEmailStep;
    person: PersonWorkspaceEntity;
    schedule: CampaignSendingSchedule;
  }): Promise<CampaignStepDispatchResult> {
    const rawEmail = person.emails?.primaryEmail ?? '';
    const recipientEmail = normalizeCampaignRecipientEmailAddress(rawEmail);
    const deliveryId = this.buildStepDeliveryId({
      campaignId: campaign.id,
      personId: person.id,
      stepId: step.id,
    });
    const senderKey = this.resolveSenderKey(step);

    if (!isNonEmptyString(recipientEmail)) {
      await this.upsertTerminalDelivery({
        deliveryId,
        campaignId: campaign.id,
        personId: person.id,
        enrollmentId: enrollment.id,
        stepId: step.id,
        channel: 'EMAIL',
        senderKey,
        recipientEmail: '',
        state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
        skipReason: CAMPAIGN_SKIP_REASON.MISSING_EMAIL_ADDRESS,
      });

      return {
        outcome: 'SKIPPED',
        deliveryId,
        reason: CAMPAIGN_SKIP_REASON.MISSING_EMAIL_ADDRESS,
        continueSequence: true,
      };
    }

    const blockedAddresses =
      await this.emailingDomainSenderService.findBlockedRecipientAddresses({
        workspaceId,
        sendKind: 'MARKETING',
        emailAddresses: [recipientEmail],
        unsubscribeTopicId: step.settings.unsubscribeTopicId ?? undefined,
      });

    if (blockedAddresses.has(recipientEmail)) {
      await this.upsertTerminalDelivery({
        deliveryId,
        campaignId: campaign.id,
        personId: person.id,
        enrollmentId: enrollment.id,
        stepId: step.id,
        channel: 'EMAIL',
        senderKey,
        recipientEmail,
        state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
        skipReason: CAMPAIGN_SKIP_REASON.SUPPRESSED,
      });

      return {
        outcome: 'SKIPPED',
        deliveryId,
        reason: CAMPAIGN_SKIP_REASON.SUPPRESSED,
        continueSequence: false,
      };
    }

    const claimToken = await this.claimDeliveryOrReturnNull({
      deliveryId,
      campaignId: campaign.id,
      personId: person.id,
      enrollmentId: enrollment.id,
      stepId: step.id,
      channel: 'EMAIL',
      senderKey,
      recipientEmail,
    });

    if (!isDefined(claimToken)) {
      return {
        outcome: 'SENT',
        deliveryId,
      };
    }

    const variables =
      await this.campaignVariableService.buildVariablesForPerson(
        workspaceId,
        person,
      );
    const parentThreadRef = step.settings.replyToPreviousStepId
      ? enrollment.context?.stepThreads?.[step.settings.replyToPreviousStepId]
      : undefined;

    if (step.settings.senderType === 'CONNECTED_ACCOUNT') {
      return this.sendViaConnectedAccount({
        workspaceId,
        campaign,
        step,
        person,
        recipientEmail,
        deliveryId,
        claimToken,
        variables,
        inReplyTo: parentThreadRef?.headerMessageId ?? undefined,
      });
    }

    return this.sendViaEmailGroup({
      workspaceId,
      campaign,
      step,
      person,
      recipientEmail,
      deliveryId,
      claimToken,
      variables,
      schedule,
      inReplyTo: parentThreadRef?.headerMessageId ?? undefined,
      parentMessageThreadId: parentThreadRef?.messageThreadId ?? undefined,
    });
  }

  async dispatchLinkedInConnectionStep({
    workspaceId,
    campaign,
    enrollment,
    step,
    person,
    schedule,
  }: {
    workspaceId: string;
    campaign: MessageCampaignWorkspaceEntity;
    enrollment: CampaignEnrollmentWorkspaceEntity;
    step: CampaignSendLinkedInConnectionStep;
    person: PersonWorkspaceEntity;
    schedule: CampaignSendingSchedule;
  }): Promise<CampaignStepDispatchResult> {
    const deliveryId = this.buildStepDeliveryId({
      campaignId: campaign.id,
      personId: person.id,
      stepId: step.id,
    });
    const senderKey = this.resolveSenderKey(step);
    const rawUrl = person.linkedinLink?.primaryLinkUrl ?? '';
    const vanitySlug = extractLinkedInVanitySlug(rawUrl);

    if (!isDefined(vanitySlug)) {
      await this.upsertTerminalDelivery({
        deliveryId,
        campaignId: campaign.id,
        personId: person.id,
        enrollmentId: enrollment.id,
        stepId: step.id,
        channel: 'LINKEDIN_CONNECTION',
        senderKey,
        recipientEmail: '',
        state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
        skipReason: CAMPAIGN_SKIP_REASON.MISSING_LINKEDIN_URL,
      });

      return {
        outcome: 'SKIPPED',
        deliveryId,
        reason: CAMPAIGN_SKIP_REASON.MISSING_LINKEDIN_URL,
        continueSequence: true,
      };
    }

    const normalizedUrl = normalizeLinkedInProfileUrl(rawUrl) ?? rawUrl;
    const messageChannelId = step.settings.messageChannelId ?? '';

    if (!isNonEmptyString(messageChannelId)) {
      return {
        outcome: 'FAILED',
        deliveryId,
        error: 'LinkedIn message channel is not configured on this step',
      };
    }

    const claimToken = await this.claimDeliveryOrReturnNull({
      deliveryId,
      campaignId: campaign.id,
      personId: person.id,
      enrollmentId: enrollment.id,
      stepId: step.id,
      channel: 'LINKEDIN_CONNECTION',
      senderKey,
      recipientEmail: normalizedUrl,
    });

    if (!isDefined(claimToken)) {
      return { outcome: 'SENT', deliveryId };
    }

    const variables =
      await this.campaignVariableService.buildVariablesForPerson(
        workspaceId,
        person,
      );
    const renderedNote = isNonEmptyString(step.settings.noteTemplate)
      ? renderCampaignTemplate(step.settings.noteTemplate, variables, {
          escapeValues: false,
        }).slice(0, 300)
      : undefined;

    try {
      const result = await this.linkedInConnectionService.sendConnectionRequest(
        {
          workspaceId,
          messageChannelId,
          personId: person.id,
          linkedInUrl: normalizedUrl,
          note: renderedNote,
        },
      );

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.SENT,
          sentAt: new Date(),
          providerMessageId: `linkedin-conn:${deliveryId}`,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'SENT',
        deliveryId,
        messageId: result.status,
      };
    } catch (error) {
      if (error instanceof LinkedInChannelException) {
        if (error.code === LinkedInChannelExceptionCode.RATE_LIMITED) {
          await this.releaseClaimBackToQueued({ deliveryId, claimToken });

          const retryAt = this.computeLinkedInDeferralTime(schedule);

          return {
            outcome: 'DEFER',
            retryAt,
            reason: error.message,
          };
        }

        const lowerMessage = error.message.toLowerCase();

        if (
          error.code === LinkedInChannelExceptionCode.INVALID_INPUT &&
          (lowerMessage.includes('already connected') ||
            lowerMessage.includes('already exists') ||
            lowerMessage.includes('pending'))
        ) {
          const isAlreadyConnected = lowerMessage.includes('already connected');

          await this.settleDelivery({
            deliveryId,
            claimToken,
            update: {
              state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
              skipReason: CAMPAIGN_SKIP_REASON.ALREADY_CONNECTED,
              ...(isAlreadyConnected ? { acceptedAt: new Date() } : {}),
              claimToken: null,
              claimExpiresAt: null,
            },
          });

          return {
            outcome: 'SKIPPED',
            deliveryId,
            reason: CAMPAIGN_SKIP_REASON.ALREADY_CONNECTED,
            continueSequence: true,
          };
        }
      }

      const errorMessage =
        error instanceof Error ? error.message : String(error);

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.UNKNOWN,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: errorMessage,
      };
    }
  }

  async dispatchLinkedInDmStep({
    workspaceId,
    campaign,
    enrollment,
    step,
    person,
    schedule,
  }: {
    workspaceId: string;
    campaign: MessageCampaignWorkspaceEntity;
    enrollment: CampaignEnrollmentWorkspaceEntity;
    step: CampaignSendLinkedInDmStep;
    person: PersonWorkspaceEntity;
    schedule: CampaignSendingSchedule;
  }): Promise<CampaignStepDispatchResult> {
    const deliveryId = this.buildStepDeliveryId({
      campaignId: campaign.id,
      personId: person.id,
      stepId: step.id,
    });
    const senderKey = this.resolveSenderKey(step);
    const rawUrl = person.linkedinLink?.primaryLinkUrl ?? '';
    const vanitySlug = extractLinkedInVanitySlug(rawUrl);

    if (!isDefined(vanitySlug)) {
      await this.upsertTerminalDelivery({
        deliveryId,
        campaignId: campaign.id,
        personId: person.id,
        enrollmentId: enrollment.id,
        stepId: step.id,
        channel: 'LINKEDIN_DM',
        senderKey,
        recipientEmail: '',
        state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
        skipReason: CAMPAIGN_SKIP_REASON.MISSING_LINKEDIN_URL,
      });

      return {
        outcome: 'SKIPPED',
        deliveryId,
        reason: CAMPAIGN_SKIP_REASON.MISSING_LINKEDIN_URL,
        continueSequence: true,
      };
    }

    const normalizedUrl = normalizeLinkedInProfileUrl(rawUrl) ?? rawUrl;
    const messageChannelId = step.settings.messageChannelId ?? '';

    if (!isNonEmptyString(messageChannelId)) {
      return {
        outcome: 'FAILED',
        deliveryId,
        error: 'LinkedIn message channel is not configured on this step',
      };
    }

    const claimToken = await this.claimDeliveryOrReturnNull({
      deliveryId,
      campaignId: campaign.id,
      personId: person.id,
      enrollmentId: enrollment.id,
      stepId: step.id,
      channel: 'LINKEDIN_DM',
      senderKey,
      recipientEmail: normalizedUrl,
    });

    if (!isDefined(claimToken)) {
      return { outcome: 'SENT', deliveryId };
    }

    const variables =
      await this.campaignVariableService.buildVariablesForPerson(
        workspaceId,
        person,
      );
    const renderedBody = renderCampaignTemplate(
      step.settings.bodyTemplate,
      variables,
      { escapeValues: false },
    );

    try {
      const sent = await this.linkedInMessageSendService.startConversation({
        workspaceId,
        messageChannelId,
        personId: person.id,
        text: renderedBody,
        idempotencyKey: deliveryId,
        fallbackLinkedInUrl: normalizedUrl,
        allowQueueing: false,
      });

      if (isDefined(sent.messageId)) {
        await this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(MessageWorkspaceEntity, {
            shouldSkipEventEmission: true,
          })
          .update(sent.messageId, { messageCampaignId: campaign.id });
      }

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.SENT,
          sentAt: new Date(),
          providerMessageId: sent.messageId ?? `linkedin-dm:${deliveryId}`,
          messageId: sent.messageId ?? null,
          messageThreadId: sent.messageThreadId ?? null,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'SENT',
        deliveryId,
        messageId: sent.messageId ?? null,
        messageThreadId: sent.messageThreadId ?? null,
      };
    } catch (error) {
      if (error instanceof LinkedInChannelException) {
        if (error.code === LinkedInChannelExceptionCode.RATE_LIMITED) {
          await this.releaseClaimBackToQueued({ deliveryId, claimToken });

          const retryAt = this.computeLinkedInDeferralTime(schedule);

          return {
            outcome: 'DEFER',
            retryAt,
            reason: error.message,
          };
        }

        const lowerMessage = error.message.toLowerCase();

        if (
          step.settings.ifNotConnected === 'SKIP_STEP' &&
          (lowerMessage.includes('not connected') ||
            lowerMessage.includes('recipient'))
        ) {
          await this.settleDelivery({
            deliveryId,
            claimToken,
            update: {
              state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
              skipReason: CAMPAIGN_SKIP_REASON.NOT_CONNECTED,
              claimToken: null,
              claimExpiresAt: null,
            },
          });

          return {
            outcome: 'SKIPPED',
            deliveryId,
            reason: CAMPAIGN_SKIP_REASON.NOT_CONNECTED,
            continueSequence: true,
          };
        }
      }

      const errorMessage =
        error instanceof Error ? error.message : String(error);

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.UNKNOWN,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: errorMessage,
      };
    }
  }

  private async sendViaConnectedAccount({
    workspaceId,
    campaign,
    step,
    person,
    recipientEmail,
    deliveryId,
    claimToken,
    variables,
    inReplyTo,
  }: {
    workspaceId: string;
    campaign: MessageCampaignWorkspaceEntity;
    step: CampaignSendEmailStep;
    person: PersonWorkspaceEntity;
    recipientEmail: string;
    deliveryId: string;
    claimToken: string;
    variables: Record<string, string>;
    inReplyTo?: string;
  }): Promise<CampaignStepDispatchResult> {
    const connectedAccountId = step.settings.connectedAccountId ?? '';

    if (!isNonEmptyString(connectedAccountId)) {
      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.CONFIGURATION_ERROR,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: 'Connected email account is not configured on this step',
      };
    }

    try {
      const rendered = await renderCampaignEmail({
        subjectTemplate: step.settings.subject,
        bodyTemplate: step.settings.bodyTemplate,
        variables,
      });

      const actorMetadata = {
        source: FieldActorSource.WORKFLOW,
        name: campaign.name || 'Campaign',
        workspaceMemberId: null,
        context: {},
      };
      const emailDocument = convertEmailBodyInputToEmailDocument({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: rendered.plainText
              ? [{ type: 'text', text: rendered.plainText }]
              : [],
          },
        ],
      });

      const composed = await this.emailComposerService.composeEmail({
        parameters: {
          connectedAccountId,
          recipients: { to: recipientEmail },
          subject: rendered.subject,
          body: emailDocument,
          inReplyTo,
        },
        context: {
          workspaceId,
          actorMetadata,
        },
        operation: EmailOperation.SEND,
      });

      if (!composed.success) {
        await this.settleDelivery({
          deliveryId,
          claimToken,
          update: {
            state: CAMPAIGN_DELIVERY_STATE.FAILED,
            failureReason: CAMPAIGN_FAILURE_REASON.CONFIGURATION_ERROR,
            claimToken: null,
            claimExpiresAt: null,
          },
        });

        return {
          outcome: 'FAILED',
          deliveryId,
          error: 'Failed to compose email from connected account',
        };
      }

      const composedData = {
        ...composed.data,
        sanitizedHtmlBody: rendered.html || composed.data.sanitizedHtmlBody,
        plainTextBody: rendered.plainText || composed.data.plainTextBody,
      };

      if (step.settings.trackOpens || step.settings.trackClicks) {
        const tracked = await this.campaignTrackingContentService
          .prepareBatch({
            workspaceId,
            template: {
              subject: composedData.sanitizedSubject,
              html: composedData.sanitizedHtmlBody,
              text: composedData.plainTextBody,
            },
            plainTextSourceHtml: composedData.sanitizedHtmlBody,
            campaignVariables: [],
            recipients: [
              {
                deliveryId,
                email: recipientEmail,
                replacements: {},
              },
            ],
          })
          .catch(() => null);

        if (isDefined(tracked)) {
          const replacements =
            tracked.replacementsByDeliveryId.get(deliveryId) ?? {};
          let html = tracked.template.html ?? composedData.sanitizedHtmlBody;

          for (const [tag, value] of Object.entries(replacements)) {
            html = html.split(`{{${tag}}}`).join(value);
          }

          composedData.sanitizedHtmlBody = html;
        }
      }

      const sendResult =
        await this.sendEmailService.sendComposedEmail(composedData);

      const persisted = composedData.shouldPersistMessage
        ? await this.sendEmailService.persistSentMessage({
            sendResult,
            data: composedData,
            workspaceId,
            createdBy: actorMetadata,
          })
        : undefined;

      if (isDefined(persisted?.messageId)) {
        await this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(MessageWorkspaceEntity, {
            shouldSkipEventEmission: true,
          })
          .update(persisted.messageId, { messageCampaignId: campaign.id });

        await this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(
            MessageParticipantWorkspaceEntity,
            { shouldSkipEventEmission: true },
          )
          .update(
            { messageId: persisted.messageId, personId: person.id },
            { messageCampaignId: campaign.id },
          );
      }

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.SENT,
          sentAt: new Date(),
          providerMessageId:
            sendResult.headerMessageId ?? `connected:${deliveryId}`,
          headerMessageId: sendResult.headerMessageId ?? null,
          messageId: persisted?.messageId ?? null,
          messageThreadId: persisted?.messageThreadId ?? null,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'SENT',
        deliveryId,
        messageId: persisted?.messageId ?? null,
        headerMessageId: sendResult.headerMessageId ?? null,
        messageThreadId: persisted?.messageThreadId ?? null,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      this.logger.warn(
        `Connected-account email step ${step.id} failed for person ${person.id}: ${errorMessage}`,
      );

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.TEMPORARY_ERROR,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: errorMessage,
      };
    }
  }

  private async sendViaEmailGroup({
    workspaceId,
    campaign,
    step,
    person,
    recipientEmail,
    deliveryId,
    claimToken,
    variables,
    schedule,
    inReplyTo,
    parentMessageThreadId,
  }: {
    workspaceId: string;
    campaign: MessageCampaignWorkspaceEntity;
    step: CampaignSendEmailStep;
    person: PersonWorkspaceEntity;
    recipientEmail: string;
    deliveryId: string;
    claimToken: string;
    variables: Record<string, string>;
    schedule: CampaignSendingSchedule;
    inReplyTo?: string;
    parentMessageThreadId?: string;
  }): Promise<CampaignStepDispatchResult> {
    const fromAddress = step.settings.fromAddress?.trim() ?? '';

    if (!isNonEmptyString(fromAddress)) {
      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.CONFIGURATION_ERROR,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: 'Email group sender address is not configured on this step',
      };
    }

    const sendRefusal = await this.emailBillingService.findEmailSendRefusal({
      workspaceId,
      spenders: {},
    });

    if (isDefined(sendRefusal)) {
      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.SKIPPED,
          skipReason: CAMPAIGN_SKIP_REASON.OUT_OF_CREDITS,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'SKIPPED',
        deliveryId,
        reason: CAMPAIGN_SKIP_REASON.OUT_OF_CREDITS,
        continueSequence: false,
      };
    }

    const slotRefusal = await this.campaignSendSlotService.findSendSlotRefusal({
      workspaceId,
    });

    if (isDefined(slotRefusal)) {
      await this.releaseClaimBackToQueued({ deliveryId, claimToken });

      return {
        outcome: 'DEFER',
        retryAt: new Date(Date.now() + 15_000),
        reason: 'WORKSPACE_SEND_SLOT_THROTTLED',
      };
    }

    const channel = this.findChannelByAddress(
      await this.findEmailGroupChannels(workspaceId),
      fromAddress,
    );

    if (!isDefined(channel)) {
      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.CONFIGURATION_ERROR,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: `Email group channel not found for ${fromAddress}`,
      };
    }

    try {
      const rendered = await renderCampaignEmail({
        subjectTemplate: step.settings.subject,
        bodyTemplate: step.settings.bodyTemplate,
        variables,
      });

      let finalHtml = rendered.html;
      let finalText = rendered.plainText;

      if (step.settings.trackOpens || step.settings.trackClicks) {
        const tracked = await this.campaignTrackingContentService
          .prepareBatch({
            workspaceId,
            template: {
              subject: rendered.subject,
              html: rendered.html,
              text: rendered.plainText,
            },
            plainTextSourceHtml: rendered.html,
            campaignVariables: [],
            recipients: [
              {
                deliveryId,
                email: recipientEmail,
                replacements: {},
              },
            ],
          })
          .catch(() => null);

        if (isDefined(tracked)) {
          const replacements =
            tracked.replacementsByDeliveryId.get(deliveryId) ?? {};
          let html = tracked.template.html ?? rendered.html;
          let text = tracked.template.text ?? rendered.plainText;

          for (const [tag, value] of Object.entries(replacements)) {
            html = html.split(`{{${tag}}}`).join(value);
            text = text.split(`{{${tag}}}`).join(value);
          }

          finalHtml = html;
          finalText = text;
        }
      }

      const threadExternalId = buildCampaignThreadExternalId({
        messageId: deliveryId,
        fromAddress,
      });
      const threadingHeaders = buildOutboundThreadingHeaders({
        threadExternalId,
        inReplyTo,
        references: inReplyTo ? [inReplyTo] : [],
      });

      const sendResult = await this.emailingDomainSenderService.sendEmail(
        workspaceId,
        channel.id,
        {
          from: fromAddress,
          to: [recipientEmail],
          subject: rendered.subject,
          html: finalHtml,
          text: finalText,
          sendKind: 'MARKETING',
          unsubscribeTopicId: step.settings.unsubscribeTopicId ?? undefined,
          headers: threadingHeaders,
        },
      );

      const messageThreadId = parentMessageThreadId ?? v4();
      const now = new Date();

      await this.persistEmailGroupMessage({
        messageId: deliveryId,
        messageThreadId,
        createThread: !isDefined(parentMessageThreadId),
        campaignId: campaign.id,
        messageChannelId: channel.id,
        fromAddress,
        recipientEmail,
        personId: person.id,
        subject: rendered.subject,
        text: finalText,
        headerMessageId: sendResult.messageId ?? threadExternalId,
        threadExternalId,
        sentAt: now,
      });

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.SENT,
          sentAt: now,
          providerMessageId: sendResult.messageId ?? deliveryId,
          headerMessageId: sendResult.messageId ?? threadExternalId,
          messageId: deliveryId,
          messageThreadId,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      await this.emailBillingService
        .billSentEmails({
          workspaceId,
          spenders: {},
          sentEmailCount: 1,
        })
        .catch((billError) => {
          this.logger.error(
            `Failed to bill campaign sequence email ${deliveryId}: ${
              billError instanceof Error ? billError.message : String(billError)
            }`,
          );
        });

      return {
        outcome: 'SENT',
        deliveryId,
        messageId: deliveryId,
        headerMessageId: sendResult.messageId ?? threadExternalId,
        messageThreadId,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      if (/rate.?limit|throttl|too many requests/i.test(errorMessage)) {
        await this.releaseClaimBackToQueued({ deliveryId, claimToken });

        return {
          outcome: 'DEFER',
          retryAt: this.scheduleWindowService.computeNextEligibleSendTime({
            now: new Date(Date.now() + 60_000),
            schedule,
          }),
          reason: errorMessage,
        };
      }

      await this.settleDelivery({
        deliveryId,
        claimToken,
        update: {
          state: CAMPAIGN_DELIVERY_STATE.FAILED,
          failureReason: CAMPAIGN_FAILURE_REASON.TEMPORARY_ERROR,
          claimToken: null,
          claimExpiresAt: null,
        },
      });

      return {
        outcome: 'FAILED',
        deliveryId,
        error: errorMessage,
      };
    }
  }

  private async persistEmailGroupMessage({
    messageId,
    messageThreadId,
    createThread,
    campaignId,
    messageChannelId,
    fromAddress,
    recipientEmail,
    personId,
    subject,
    text,
    headerMessageId,
    threadExternalId,
    sentAt,
  }: {
    messageId: string;
    messageThreadId: string;
    createThread: boolean;
    campaignId: string;
    messageChannelId: string;
    fromAddress: string;
    recipientEmail: string;
    personId: string;
    subject: string;
    text: string;
    headerMessageId: string;
    threadExternalId: string;
    sentAt: Date;
  }): Promise<void> {
    if (createThread) {
      await this.workspaceOrmManager
        .getRepositoryWithoutPermissionChecks(MessageThreadWorkspaceEntity, {
          shouldSkipEventEmission: true,
        })
        .insert({ id: messageThreadId });
    }

    await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(MessageWorkspaceEntity, {
        shouldSkipEventEmission: true,
      })
      .insert({
        id: messageId,
        headerMessageId,
        messageThreadId,
        messageCampaignId: campaignId,
        subject,
        text,
        receivedAt: sentAt,
      });

    await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(
        MessageChannelMessageAssociationWorkspaceEntity,
        { shouldSkipEventEmission: true },
      )
      .insert({
        messageChannelId,
        messageId,
        messageExternalId: headerMessageId,
        messageThreadExternalId: threadExternalId,
        direction: MessageDirection.OUTGOING,
      });

    await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(MessageParticipantWorkspaceEntity, {
        shouldSkipEventEmission: true,
      })
      .insert([
        {
          messageId,
          role: MessageParticipantRole.FROM,
          handle: fromAddress,
        },
        {
          messageId,
          role: MessageParticipantRole.TO,
          handle: recipientEmail,
          personId,
          messageCampaignId: campaignId,
        },
      ]);
  }

  async findEmailGroupSenderIssue({
    workspaceId,
    sequence,
  }: {
    workspaceId: string;
    sequence: CampaignSequenceDefinition;
  }): Promise<string | null> {
    const fromAddresses = sequence.steps.flatMap((step) =>
      step.type === 'SEND_EMAIL' &&
      step.settings.senderType === 'EMAIL_GROUP' &&
      isDefined(step.settings.fromAddress)
        ? [step.settings.fromAddress]
        : [],
    );

    if (fromAddresses.length === 0) {
      return null;
    }

    const channels = await this.findEmailGroupChannels(workspaceId);
    const isLogDriver =
      this.twentyConfigService.get('EMAILING_DOMAIN_DRIVER') ===
      EmailingDomainDriver.LOG;

    for (const fromAddress of fromAddresses) {
      const channel = this.findChannelByAddress(channels, fromAddress);

      if (!isDefined(channel)) {
        return `No email channel is configured for ${fromAddress}`;
      }

      if (
        !isLogDriver &&
        !isDefined(channel.connectedAccount?.connectionParameters?.SMTP)
      ) {
        return `SMTP is not configured for ${fromAddress}`;
      }
    }

    return null;
  }

  private findEmailGroupChannels(
    workspaceId: string,
  ): Promise<MessageChannelEntity[]> {
    return this.messageChannelRepository.find({
      where: { workspaceId, type: MessageChannelType.EMAIL_GROUP },
      relations: { connectedAccount: true },
    });
  }

  private findChannelByAddress(
    channels: MessageChannelEntity[],
    address: string,
  ): MessageChannelEntity | undefined {
    const normalizedAddress = address.trim().toLowerCase();

    return channels.find(
      (channel) =>
        channel.connectedAccount?.handle?.trim().toLowerCase() ===
          normalizedAddress ||
        channel.handle?.trim().toLowerCase() === normalizedAddress,
    );
  }

  private async claimDeliveryOrReturnNull({
    deliveryId,
    campaignId,
    personId,
    enrollmentId,
    stepId,
    channel,
    senderKey,
    recipientEmail,
  }: {
    deliveryId: string;
    campaignId: string;
    personId: string;
    enrollmentId: string;
    stepId: string;
    channel: CampaignDeliveryChannel;
    senderKey: string;
    recipientEmail: string;
  }): Promise<string | null> {
    const repo = this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
      CampaignDeliveryWorkspaceEntity,
      { shouldSkipEventEmission: true },
    );

    const existing = await repo.findOneBy({ id: deliveryId });

    if (
      isDefined(existing) &&
      existing.state !== CAMPAIGN_DELIVERY_STATE.QUEUED
    ) {
      return null;
    }

    const claimToken = v4();
    const claimExpiresAt = new Date(
      Date.now() + CAMPAIGN_DELIVERY_CLAIM_TTL_MS,
    );

    if (!isDefined(existing)) {
      await repo.insert({
        id: deliveryId,
        campaignId,
        personId,
        enrollmentId,
        stepId,
        channel,
        senderKey,
        recipientEmail,
        state: CAMPAIGN_DELIVERY_STATE.SENDING,
        claimToken,
        claimExpiresAt,
      });

      return claimToken;
    }

    const result = await repo.update(
      { id: deliveryId, state: CAMPAIGN_DELIVERY_STATE.QUEUED },
      {
        state: CAMPAIGN_DELIVERY_STATE.SENDING,
        claimToken,
        claimExpiresAt,
      },
    );

    return (result.affected ?? 0) > 0 ? claimToken : null;
  }

  private async upsertTerminalDelivery({
    deliveryId,
    campaignId,
    personId,
    enrollmentId,
    stepId,
    channel,
    senderKey,
    recipientEmail,
    state,
    skipReason,
  }: {
    deliveryId: string;
    campaignId: string;
    personId: string;
    enrollmentId: string;
    stepId: string;
    channel: CampaignDeliveryChannel;
    senderKey: string;
    recipientEmail: string;
    state: typeof CAMPAIGN_DELIVERY_STATE.SKIPPED;
    skipReason: (typeof CAMPAIGN_SKIP_REASON)[keyof typeof CAMPAIGN_SKIP_REASON];
  }): Promise<void> {
    const repo = this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
      CampaignDeliveryWorkspaceEntity,
      { shouldSkipEventEmission: true },
    );

    const existing = await repo.findOneBy({ id: deliveryId });

    if (isDefined(existing)) {
      await repo.update(deliveryId, { state, skipReason });

      return;
    }

    await repo.insert({
      id: deliveryId,
      campaignId,
      personId,
      enrollmentId,
      stepId,
      channel,
      senderKey,
      recipientEmail,
      state,
      skipReason,
    });
  }

  private async settleDelivery({
    deliveryId,
    claimToken,
    update,
  }: {
    deliveryId: string;
    claimToken: string;
    update: Partial<CampaignDeliveryWorkspaceEntity>;
  }): Promise<void> {
    await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(CampaignDeliveryWorkspaceEntity, {
        shouldSkipEventEmission: true,
      })
      .update({ id: deliveryId, claimToken }, update);
  }

  private async releaseClaimBackToQueued({
    deliveryId,
    claimToken,
  }: {
    deliveryId: string;
    claimToken: string;
  }): Promise<void> {
    await this.settleDelivery({
      deliveryId,
      claimToken,
      update: {
        state: CAMPAIGN_DELIVERY_STATE.QUEUED,
        claimToken: null,
        claimExpiresAt: null,
      },
    });
  }

  private computeLinkedInDeferralTime(schedule: CampaignSendingSchedule): Date {
    // Defer 15 minutes or to the next sending window when LinkedIn safety guard rate-limits.
    const candidate = new Date(Date.now() + 15 * 60_000);

    return this.scheduleWindowService.computeNextEligibleSendTime({
      now: candidate,
      schedule,
    });
  }
}
