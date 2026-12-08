import { type CampaignConditionPredicate } from '@/types/CampaignSequence';

export const CAMPAIGN_CONDITION_STEP_NAMES: Partial<
  Record<CampaignConditionPredicate['kind'], string>
> = {
  EMAIL_OPENED: 'Email opened',
  LINK_CLICKED: 'Link clicked',
  REPLIED: 'Replied',
  LINKEDIN_CONNECTION_ACCEPTED: 'Connection accepted',
  HAS_LINKEDIN_PROFILE: 'Has LinkedIn profile',
};
