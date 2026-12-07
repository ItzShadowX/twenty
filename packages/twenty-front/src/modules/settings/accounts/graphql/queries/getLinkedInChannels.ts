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
    effectiveDailySendLimit
    hourlySendCount
    hourlySendLimit
    dailyNewConversationCount
    dailyNewConversationLimit
    effectiveDailyNewConversationLimit
    isWarmupEnabled
    warmupStage
    warmupDayNumber
    queuedSendCount
    dailyConnectionCount
    effectiveDailyConnectionLimit
    weeklyConnectionCount
    weeklyConnectionLimit
    queuedConnectionCount
    pollIntervalMinutes
    nextPollAfter
    throttleRetryAfter
    throttleFailureCount
    activeHoursEnabled
    activeHoursStart
    activeHoursEnd
    timezone
    proxyHostDisplay
    hasProxy
    lastProxyIp
    lastProxyCountry
    proxyDriftWarning
    hasCompanionCookies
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
