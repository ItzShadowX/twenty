import { isDefined } from 'twenty-shared/utils';

import { CampaignSentPreview } from '@/activities/emails/components/CampaignSentPreview';
import { CampaignWorkflowShell } from '@/activities/emails/sequence/components/CampaignWorkflowShell';
import { useTargetMessageCampaign } from '@/activities/emails/hooks/useTargetMessageCampaign';

export const MessageCampaignBodyWidget = () => {
  const { campaign, isDraft } = useTargetMessageCampaign();

  if (!isDefined(campaign)) {
    return null;
  }

  // Legacy sent single-message campaigns keep their read-only email preview;
  // all drafts and sequence campaigns reuse the native Workflow editor.
  if (campaign.mode === 'SINGLE_MESSAGE' && !isDraft) {
    return <CampaignSentPreview key={campaign.id} campaign={campaign} />;
  }

  return <CampaignWorkflowShell key={campaign.id} campaign={campaign} />;
};
