import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { MessageParticipantRole } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { In, LessThan, Repository } from 'typeorm';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignEngagementSignalService } from 'src/modules/emailing/sequence/services/campaign-engagement-signal.service';
import { type DetectCampaignRepliesJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';
import { buildCampaignReplySenderKeys } from 'src/modules/emailing/sequence/utils/build-campaign-reply-sender-keys.util';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';
import { MessageParticipantWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-participant.workspace-entity';

const AUTO_REPLY_SUBJECT_PATTERN =
  /^(automatic reply|out of office|auto:?|ooo:|vacation|away from)/i;

@Injectable()
export class CampaignReplyDetectionService {
  private readonly logger = new Logger(CampaignReplyDetectionService.name);

  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly signalService: CampaignEngagementSignalService,
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
  ) {}

  async detectReplies(data: DetectCampaignRepliesJobData): Promise<void> {
    if (data.incomingMessages.length === 0) {
      return;
    }

    const authContext = buildSystemAuthContext(data.workspaceId);

    await this.workspaceOrmManager
      .executeInWorkspaceContext(async () => {
        const deliveryRepo =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
            CampaignDeliveryWorkspaceEntity,
            { shouldSkipEventEmission: true },
          );
        const enrollmentRepo =
          this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
            CampaignEnrollmentWorkspaceEntity,
            { shouldSkipEventEmission: true },
          );

        for (const message of data.incomingMessages) {
          if (this.isAutomatedOutOfOffice(message)) {
            continue;
          }

          const receivedAt = isDefined(message.receivedAt)
            ? new Date(message.receivedAt)
            : null;
          const occurredAt = receivedAt ?? new Date();

          // Tier 1: Exact RFC 5322 In-Reply-To / References header match (covers cross-channel EMAIL_GROUP -> Gmail/MS replies).
          const referencedHeaderIds = [
            ...(isDefined(message.inReplyToHeader)
              ? [message.inReplyToHeader]
              : []),
            ...(message.referencesHeaders ?? []),
          ]
            .map((value) => value.trim())
            .filter(Boolean);

          if (referencedHeaderIds.length > 0) {
            const headerDeliveries = await deliveryRepo.find({
              where: {
                headerMessageId: In(referencedHeaderIds),
                state: CAMPAIGN_DELIVERY_STATE.SENT,
              },
              select: ['id', 'enrollmentId'],
            });

            if (headerDeliveries.length > 0) {
              for (const delivery of headerDeliveries) {
                await this.signalService.onReplyDetected({
                  workspaceId: data.workspaceId,
                  deliveryId: delivery.id,
                  enrollmentId: delivery.enrollmentId,
                  channel: message.channelType,
                  occurredAt,
                });
              }

              continue;
            }
          }

          // Without a date there is no telling old synced mail from a reply.
          if (!isDefined(receivedAt)) {
            continue;
          }

          // Tier 2: Same messageThreadId match (covers personal ConnectedAccount email & LinkedIn DM threads).
          if (isDefined(message.messageThreadId)) {
            const threadDeliveries = await deliveryRepo.find({
              where: {
                messageThreadId: message.messageThreadId,
                state: CAMPAIGN_DELIVERY_STATE.SENT,
                sentAt: LessThan(receivedAt),
              },
              select: ['id', 'enrollmentId'],
            });

            if (threadDeliveries.length > 0) {
              for (const delivery of threadDeliveries) {
                await this.signalService.onReplyDetected({
                  workspaceId: data.workspaceId,
                  deliveryId: delivery.id,
                  enrollmentId: delivery.enrollmentId,
                  channel: message.channelType,
                  occurredAt,
                });
              }

              continue;
            }
          }

          // Tier 3: a new thread or subject, written back to whoever contacted them.
          if (message.senderPersonIds.length === 0) {
            continue;
          }

          const senderKeys = await this.findReplySenderKeys({
            workspaceId: data.workspaceId,
            message,
          });

          if (senderKeys.length === 0) {
            continue;
          }

          const earlierDeliveries = await deliveryRepo.find({
            where: {
              personId: In(message.senderPersonIds),
              senderKey: In(senderKeys),
              state: CAMPAIGN_DELIVERY_STATE.SENT,
              sentAt: LessThan(receivedAt),
            },
            select: ['enrollmentId'],
          });
          const contactedEnrollmentIds = [
            ...new Set(
              earlierDeliveries
                .map((delivery) => delivery.enrollmentId)
                .filter(isDefined),
            ),
          ];

          if (contactedEnrollmentIds.length === 0) {
            continue;
          }

          const enrollments = await enrollmentRepo.find({
            where: {
              id: In(contactedEnrollmentIds),
              status: In(NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES),
            },
            select: ['id'],
          });

          for (const enrollment of enrollments) {
            await this.signalService.onReplyDetected({
              workspaceId: data.workspaceId,
              enrollmentId: enrollment.id,
              channel: message.channelType,
              occurredAt,
            });
          }
        }
      }, authContext)
      .catch((error) => {
        this.logger.warn(
          `Campaign reply detection failed for workspace ${data.workspaceId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
  }

  private async findReplySenderKeys({
    workspaceId,
    message,
  }: {
    workspaceId: string;
    message: DetectCampaignRepliesJobData['incomingMessages'][number];
  }): Promise<string[]> {
    const messageChannel = await this.messageChannelRepository.findOne({
      where: { id: message.messageChannelId, workspaceId },
    });

    if (!isDefined(messageChannel)) {
      return [];
    }

    const recipients = await this.workspaceOrmManager
      .getRepositoryWithoutPermissionChecks(MessageParticipantWorkspaceEntity, {
        shouldSkipEventEmission: true,
      })
      .find({
        where: {
          messageId: message.messageId,
          role: In([
            MessageParticipantRole.TO,
            MessageParticipantRole.CC,
            MessageParticipantRole.BCC,
          ]),
        },
        select: ['handle'],
      });

    return buildCampaignReplySenderKeys({
      channelType: message.channelType,
      messageChannel,
      recipientHandles: recipients
        .map((recipient) => recipient.handle)
        .filter(isDefined),
    });
  }

  private isAutomatedOutOfOffice(
    message: DetectCampaignRepliesJobData['incomingMessages'][number],
  ): boolean {
    const autoSubmitted = message.autoSubmittedHeader?.trim().toLowerCase();

    if (
      isDefined(autoSubmitted) &&
      autoSubmitted !== '' &&
      autoSubmitted !== 'no'
    ) {
      return true;
    }

    const precedence = message.precedenceHeader?.trim().toLowerCase();

    if (
      precedence === 'auto_reply' ||
      precedence === 'bulk' ||
      precedence === 'junk'
    ) {
      return true;
    }

    if (
      isDefined(message.subject) &&
      AUTO_REPLY_SUBJECT_PATTERN.test(message.subject.trim())
    ) {
      return true;
    }

    return false;
  }
}
