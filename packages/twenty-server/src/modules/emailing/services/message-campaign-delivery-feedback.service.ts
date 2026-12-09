import { Injectable, Optional } from '@nestjs/common';

import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { type CampaignProviderOutcome } from 'src/engine/core-modules/emailing-domain/types/campaign-provider-outcome.type';
import { buildCampaignDeliveryOutcomeUpdate } from 'src/engine/core-modules/emailing-domain/utils/build-campaign-delivery-outcome-update.util';
import { MessageCampaignStatisticsService } from 'src/modules/emailing/services/message-campaign-statistics.service';
import { CampaignEngagementSignalService } from 'src/modules/emailing/sequence/services/campaign-engagement-signal.service';
import { CAMPAIGN_PROVIDER_OUTCOME } from 'src/engine/core-modules/emailing-domain/constants/campaign-provider-outcome.constant';
import { CommunicationRotationService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation.service';
import { isDefined } from 'twenty-shared/utils';

@Injectable()
export class MessageCampaignDeliveryFeedbackService {
  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly messageCampaignStatisticsService: MessageCampaignStatisticsService,
    @Optional()
    private readonly campaignEngagementSignalService?: CampaignEngagementSignalService,
    @Optional()
    private readonly communicationRotationService?: CommunicationRotationService,
  ) {}

  async recordProviderOutcomeByProviderMessageId({
    workspaceId,
    providerMessageId,
    outcome,
  }: {
    workspaceId: string;
    providerMessageId: string;
    outcome: CampaignProviderOutcome;
  }): Promise<void> {
    const update = buildCampaignDeliveryOutcomeUpdate({
      outcome,
      occurredAt: new Date(),
    });

    if (Object.keys(update).length === 0) {
      return;
    }

    // Matched and stamped in one statement rather than a lookup followed by an
    // update: providerMessageId is unique per workspace, so this settles the
    // same single row, halves the queries a webhook costs, and closes the
    // window where the row could change between the two.
    const {
      generatedMaps: [updatedDelivery],
    } = await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
      const campaignDeliveryRepository =
        this.workspaceOrmManager.getRepositoryWithoutPermissionChecks(
          CampaignDeliveryWorkspaceEntity,
          { shouldSkipEventEmission: true },
        );
      return campaignDeliveryRepository.update({ providerMessageId }, update, {
        columnsToReturn: ['id', 'campaignId', 'senderKey'],
      });
    }, buildSystemAuthContext(workspaceId));

    if (!isDefined(updatedDelivery)) {
      return;
    }

    if (outcome === CAMPAIGN_PROVIDER_OUTCOME.BOUNCED) {
      await this.campaignEngagementSignalService?.onHardBounce({
        workspaceId,
        deliveryId: updatedDelivery.id,
      });

      if (isDefined(updatedDelivery.senderKey)) {
        await this.communicationRotationService?.recordDeliveryFeedback({
          workspaceId,
          senderKey: updatedDelivery.senderKey,
          outcome: 'BOUNCED',
        });
      }
    }

    if (
      outcome === CAMPAIGN_PROVIDER_OUTCOME.COMPLAINED &&
      isDefined(updatedDelivery.senderKey)
    ) {
      await this.communicationRotationService?.recordDeliveryFeedback({
        workspaceId,
        senderKey: updatedDelivery.senderKey,
        outcome: 'COMPLAINED',
      });
    }

    await this.messageCampaignStatisticsService.scheduleRefresh({
      workspaceId,
      campaignId: updatedDelivery.campaignId,
    });
  }
}
