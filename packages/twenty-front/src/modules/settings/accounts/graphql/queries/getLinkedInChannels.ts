import { gql } from '@apollo/client';

export const LINKEDIN_CHANNEL_FRAGMENT = gql`
  fragment LinkedInChannelFields on LinkedInChannel {
    id
    connectedAccountId
    handle
    displayName
    isSyncEnabled
    isContactAutoCreationEnabled
    syncStatus
    syncedAt
    authFailedAt
    authFailedReason
    dailySendCount
    dailySendLimit
    pollIntervalMinutes
    proxyHostDisplay
    hasProxy
    userAgent
    createdAt
  }
`;

export const GET_LINKEDIN_CHANNELS = gql`
  ${LINKEDIN_CHANNEL_FRAGMENT}
  query LinkedInChannels {
    linkedinChannels {
      ...LinkedInChannelFields
    }
  }
`;
