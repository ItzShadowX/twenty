import { gql } from '@apollo/client';

import { LINKEDIN_CHANNEL_FRAGMENT } from '@/settings/accounts/graphql/queries/getLinkedInChannels';

export const LINKEDIN_LOGIN_SESSION_FRAGMENT = gql`
  ${LINKEDIN_CHANNEL_FRAGMENT}
  fragment LinkedInLoginSessionFields on LinkedInLoginSession {
    sessionId
    status
    currentUrl
    screenshotBase64
    frameSeq
    viewportWidth
    viewportHeight
    expiresAt
    errorMessage
    channel {
      ...LinkedInChannelFields
    }
  }
`;

export const START_LINKEDIN_LOGIN_SESSION = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  mutation StartLinkedInLoginSession($input: StartLinkedInLoginSessionInput) {
    startLinkedInLoginSession(input: $input) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const GET_LINKEDIN_LOGIN_SESSION_STATE = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  query LinkedInLoginSessionState($sessionId: String!, $lastFrameSeq: Int) {
    linkedinLoginSessionState(
      sessionId: $sessionId
      lastFrameSeq: $lastFrameSeq
    ) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const SEND_LINKEDIN_LOGIN_INPUT = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  mutation SendLinkedInLoginInput($input: LinkedInLoginInput!) {
    sendLinkedInLoginInput(input: $input) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const COMPLETE_LINKEDIN_LOGIN_SESSION = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  mutation CompleteLinkedInLoginSession($sessionId: String!) {
    completeLinkedInLoginSession(sessionId: $sessionId) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const CANCEL_LINKEDIN_LOGIN_SESSION = gql`
  mutation CancelLinkedInLoginSession($sessionId: String!) {
    cancelLinkedInLoginSession(sessionId: $sessionId)
  }
`;

export const TEST_LINKEDIN_PROXY = gql`
  mutation TestLinkedInProxy($proxyUrl: String!) {
    testLinkedInProxy(proxyUrl: $proxyUrl) {
      ok
      ip
      country
      proxyHostDisplay
      errorMessage
    }
  }
`;
