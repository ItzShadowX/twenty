import { isValidUuid } from './validation/isValidUuid';

const LINKEDIN_CAMPAIGN_FROM_PREFIX = 'linkedin+';
const LINKEDIN_CAMPAIGN_FROM_DOMAIN = '@twenty.linkedin';

export const encodeLinkedInCampaignFromAddress = (
  messageChannelId: string,
): string =>
  `${LINKEDIN_CAMPAIGN_FROM_PREFIX}${messageChannelId.trim().toLowerCase()}${LINKEDIN_CAMPAIGN_FROM_DOMAIN}`;

export const extractLinkedInChannelIdFromCampaignFromAddress = (
  fromAddress: string | null | undefined,
): string | null => {
  if (typeof fromAddress !== 'string') {
    return null;
  }

  const normalized = fromAddress.trim().toLowerCase();

  if (
    !normalized.startsWith(LINKEDIN_CAMPAIGN_FROM_PREFIX) ||
    !normalized.endsWith(LINKEDIN_CAMPAIGN_FROM_DOMAIN)
  ) {
    return null;
  }

  const channelId = normalized.slice(
    LINKEDIN_CAMPAIGN_FROM_PREFIX.length,
    normalized.length - LINKEDIN_CAMPAIGN_FROM_DOMAIN.length,
  );

  return isValidUuid(channelId) ? channelId : null;
};

export const isLinkedInCampaignFromAddress = (
  fromAddress: string | null | undefined,
): boolean =>
  extractLinkedInChannelIdFromCampaignFromAddress(fromAddress) !== null;
