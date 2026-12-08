import { Injectable, Logger } from '@nestjs/common';

import { type CampaignEnrollmentStatus } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignEngagementSignalService } from 'src/modules/emailing/sequence/services/campaign-engagement-signal.service';
import { type DetectCampaignRepliesJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { CampaignEnrollmentWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-enrollment.workspace-entity';

const ACTIVE_REPLY_MATCH_STATUSES: CampaignEnrollmentStatus[] = [
  'ENROLLED',
  'ACTIVE',
  'WAITING_DELAY',
  'WAITING_SEND_SLOT',
  'PAUSED',
];

const AUTO_REPLY_SUBJECT_PATTERN =
  /^(automatic reply|out of office|auto:?|ooo:|vacation|away from)/i;

@Injectable()
export class CampaignReplyDetectionService {
  private readonly logger = new Logger(CampaignReplyDetectionService.name);

  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly signalService: CampaignEngagementSignalService,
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

          const occurredAt = new Date(message.receivedAt);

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

          // Tier 2: Same messageThreadId match (covers personal ConnectedAccount email & LinkedIn DM threads).
          if (isDefined(message.messageThreadId)) {
            const threadDeliveries = await deliveryRepo.find({
              where: {
                messageThreadId: message.messageThreadId,
                state: CAMPAIGN_DELIVERY_STATE.SENT,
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

          // Tier 3: Active enrollment match for the sender Person (covers replies started on a new thread/subject).
          if (message.senderPersonIds.length > 0) {
            const enrollments = await enrollmentRepo.find({
              where: {
                personId: In(message.senderPersonIds),
                status: In(ACTIVE_REPLY_MATCH_STATUSES),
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
