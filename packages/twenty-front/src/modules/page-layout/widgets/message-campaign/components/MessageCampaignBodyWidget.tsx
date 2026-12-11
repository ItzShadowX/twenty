import { isDefined } from 'twenty-shared/utils';

import { CampaignWorkflowShell } from '@/activities/emails/sequence/components/CampaignWorkflowShell';
import { useTargetMessageCampaign } from '@/activities/emails/hooks/useTargetMessageCampaign';

export const MessageCampaignBodyWidget = () => {
  const { campaign } = useTargetMessageCampaign();

  if (!isDefined(campaign)) {
    return null;
  }

  return <CampaignWorkflowShell key={campaign.id} campaign={campaign} />;
};
