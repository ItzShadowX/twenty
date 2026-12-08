import { isDefined } from 'twenty-shared/utils';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { CAMPAIGN_FAILURE_REASON } from 'src/engine/core-modules/emailing-domain/constants/campaign-failure-reason.constant';
import { CAMPAIGN_SKIP_REASON } from 'src/engine/core-modules/emailing-domain/constants/campaign-skip-reason.constant';
import { type CampaignStepDispatchResult } from 'src/modules/emailing/sequence/types/campaign-step-dispatch-result.type';
import { type CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';

// What an earlier attempt at the same step already did. Null means nothing was
// sent yet and the step is free to send.
export const buildRecordedDeliveryResult = ({
  delivery,
  now,
}: {
  delivery: CampaignDeliveryWorkspaceEntity | null;
  now: Date;
}): CampaignStepDispatchResult | null => {
  if (!isDefined(delivery)) {
    return null;
  }

  const deliveryId = delivery.id;

  switch (delivery.state) {
    case CAMPAIGN_DELIVERY_STATE.QUEUED:
      return null;

    case CAMPAIGN_DELIVERY_STATE.SENT:
      return {
        outcome: 'SENT',
        deliveryId,
        messageId: delivery.messageId,
        headerMessageId: delivery.headerMessageId,
        messageThreadId: delivery.messageThreadId,
      };

    case CAMPAIGN_DELIVERY_STATE.SKIPPED:
      return {
        outcome: 'SKIPPED',
        deliveryId,
        reason: delivery.skipReason ?? CAMPAIGN_SKIP_REASON.SUPPRESSED,
        continueSequence:
          isDefined(delivery.skipReason) &&
          delivery.skipReason !== CAMPAIGN_SKIP_REASON.SUPPRESSED,
      };

    case CAMPAIGN_DELIVERY_STATE.FAILED:
      return {
        outcome: 'FAILED',
        deliveryId,
        error: `Delivery failed: ${delivery.failureReason ?? CAMPAIGN_FAILURE_REASON.UNKNOWN}`,
      };

    case CAMPAIGN_DELIVERY_STATE.SENDING:
      // Once the claim expires the provider may or may not have the message,
      // so the step fails rather than risking a second send.
      return isDefined(delivery.claimExpiresAt) &&
        new Date(delivery.claimExpiresAt) > now
        ? {
            outcome: 'DEFER',
            retryAt: new Date(delivery.claimExpiresAt),
            reason: 'DELIVERY_CLAIMED',
          }
        : {
            outcome: 'FAILED',
            deliveryId,
            error: `Delivery failed: ${CAMPAIGN_FAILURE_REASON.CLAIM_EXPIRED}`,
          };
  }
};
