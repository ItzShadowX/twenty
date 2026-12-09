import { gql } from '@apollo/client';

import { LINKEDIN_CHANNEL_FRAGMENT } from '@/settings/accounts/graphql/queries/getLinkedInChannels';

export const LINKEDIN_LOGIN_SESSION_FRAGMENT = gql`
  ${LINKEDIN_CHANNEL_FRAGMENT}
  fragment LinkedInLoginSessionFields on LinkedInLoginSession {
    sessionId
    status
    verificationMethod
    challengeMessage
    captcha {
      image
      left
      top
      width
      height
    }
    expiresAt
    errorMessage
    channel {
      ...LinkedInChannelFields
    }
  }
`;

export const START_LINKEDIN_LOGIN_SESSION = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  mutation StartLinkedInLoginSession($input: StartLinkedInLoginSessionInput!) {
    startLinkedInLoginSession(input: $input) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const GET_LINKEDIN_LOGIN_SESSION_STATE = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  query LinkedInLoginSessionState($sessionId: String!) {
    linkedinLoginSessionState(sessionId: $sessionId) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const SUBMIT_LINKEDIN_LOGIN_VERIFICATION_CODE = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  mutation SubmitLinkedInLoginVerificationCode(
    $input: SubmitLinkedInLoginVerificationCodeInput!
  ) {
    submitLinkedInLoginVerificationCode(input: $input) {
      ...LinkedInLoginSessionFields
    }
  }
`;

export const CLICK_LINKEDIN_LOGIN_CAPTCHA = gql`
  ${LINKEDIN_LOGIN_SESSION_FRAGMENT}
  mutation ClickLinkedInLoginCaptcha($input: ClickLinkedInLoginCaptchaInput!) {
    clickLinkedInLoginCaptcha(input: $input) {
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
