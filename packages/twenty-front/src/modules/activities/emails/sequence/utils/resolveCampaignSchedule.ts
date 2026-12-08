import { doNotTranslate } from 'twenty-shared/i18n';
import { type CampaignSendingSchedule } from 'twenty-shared/types';
import { buildDefaultCampaignSendingSchedule } from 'twenty-shared/utils';

import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';

export const resolveCampaignSchedule = (
  campaign: MessageCampaign,
): CampaignSendingSchedule =>
  campaign.sendingSchedule ??
  buildDefaultCampaignSendingSchedule(doNotTranslate('UTC'));
