import { StandardObjectNameSingular } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';
import { CampaignScheduleSettingsForm } from '@/side-panel/pages/campaign-sequence/components/SidePanelCampaignScheduleSettingsPage';

export const CampaignTriggerScheduleDetail = ({
  campaignId,
}: {
  campaignId: string;
}) => {
  const { record: campaign } = useFindOneRecord<MessageCampaign>({
    objectNameSingular: StandardObjectNameSingular.MessageCampaign,
    objectRecordId: campaignId,
  });

  if (!isDefined(campaign)) {
    return null;
  }

  return <CampaignScheduleSettingsForm key={campaign.id} campaign={campaign} />;
};
