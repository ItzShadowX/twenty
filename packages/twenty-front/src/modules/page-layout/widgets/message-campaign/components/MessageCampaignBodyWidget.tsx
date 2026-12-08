import { isDefined } from 'twenty-shared/utils';

import { CampaignSentPreview } from '@/activities/emails/components/CampaignSentPreview';
import { CampaignSequenceBuilder } from '@/activities/emails/sequence/components/CampaignSequenceBuilder';
import { useTargetMessageCampaign } from '@/activities/emails/hooks/useTargetMessageCampaign';

export const MessageCampaignBodyWidget = () => {
  const { campaign, isDraft } = useTargetMessageCampaign();

  if (!isDefined(campaign)) {
    return null;
  }

  // Legacy sent single-message campaigns keep their read-only email preview;
  // all drafts and sequence campaigns render the multi-step sequence canvas.
  if (campaign.mode === 'SINGLE_MESSAGE' && !isDraft) {
    return <CampaignSentPreview key={campaign.id} campaign={campaign} />;
  }

  return <CampaignSequenceBuilder key={campaign.id} campaign={campaign} />;
};
