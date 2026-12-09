import { LinkedInLoginVerificationMethod } from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';
import {
  classifyLinkedInLoginStep,
  isAuthenticatedLinkedInUrl,
  type LinkedInLoginPageSnapshot,
} from 'src/modules/messaging/linkedin/utils/linkedin-login-step.util';

const LOGIN_PAGE: LinkedInLoginPageSnapshot = {
  url: 'https://www.linkedin.com/login',
  hasSessionCookies: false,
  hasSubmitMarker: false,
  hasPasswordInput: true,
  hasCaptcha: false,
  pinInputDescriptor: null,
  errorText: null,
  challengeText: null,
  pageText: 'Sign in',
  diagnostics: {
    heading: 'Sign in',
    visibleInputs: [],
    buttonLabels: [],
    frameUrls: [],
    textSample: '',
  },
};

const CHECKPOINT_PAGE: LinkedInLoginPageSnapshot = {
  ...LOGIN_PAGE,
  url: 'https://www.linkedin.com/checkpoint/challenge/abc',
  hasPasswordInput: false,
};

describe('isAuthenticatedLinkedInUrl', () => {
  it('returns false during login, authwall, and checkpoint flows', () => {
    expect(isAuthenticatedLinkedInUrl('https://www.linkedin.com/login')).toBe(
      false,
    );
    expect(
      isAuthenticatedLinkedInUrl(
        'https://www.linkedin.com/checkpoint/challenge/123',
      ),
    ).toBe(false);
    expect(
      isAuthenticatedLinkedInUrl('https://www.linkedin.com/uas/login'),
    ).toBe(false);
    expect(isAuthenticatedLinkedInUrl('https://example.com/feed')).toBe(false);
  });

  it('returns true once navigated to authenticated LinkedIn pages', () => {
    expect(isAuthenticatedLinkedInUrl('https://www.linkedin.com/feed/')).toBe(
      true,
    );
    expect(
      isAuthenticatedLinkedInUrl('https://www.linkedin.com/messaging/'),
    ).toBe(true);
  });
});

describe('classifyLinkedInLoginStep', () => {
  it('treats session cookies as authenticated unless a challenge is still on screen', () => {
    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/feed/',
        hasPasswordInput: false,
        hasSessionCookies: true,
      }),
    ).toEqual({ kind: 'AUTHENTICATED' });

    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        hasSessionCookies: true,
        pinInputDescriptor: 'pin',
      }).kind,
    ).toBe('VERIFICATION_CODE');
  });

  it('does not treat session cookies on a checkpoint page as signed in', () => {
    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        hasSessionCookies: true,
        pageText: 'Add a phone number to secure your account',
      }).kind,
    ).not.toBe('AUTHENTICATED');
  });

  it('shows a captcha even while the submitted form is still on screen', () => {
    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        hasSubmitMarker: true,
        hasCaptcha: true,
      }),
    ).toEqual({ kind: 'CAPTCHA' });
  });

  it('stays pending while the submitted form has not navigated yet', () => {
    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        hasSubmitMarker: true,
        pinInputDescriptor: 'pin',
      }),
    ).toEqual({ kind: 'PENDING' });

    expect(
      classifyLinkedInLoginStep({ ...LOGIN_PAGE, hasSubmitMarker: true }),
    ).toEqual({ kind: 'PENDING' });
  });

  it('reports rejected credentials from the inline login error', () => {
    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/checkpoint/lg/login-submit',
        errorText: 'Wrong email or password.',
      }),
    ).toEqual({
      kind: 'INVALID_CREDENTIALS',
      errorText: 'Wrong email or password.',
    });
  });

  it('detects the verification channel of a code challenge', () => {
    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        pinInputDescriptor: 'input__email_verification_pin pin',
        challengeText: 'Enter the 6-digit code we sent to a***@example.com',
      }),
    ).toEqual({
      kind: 'VERIFICATION_CODE',
      method: LinkedInLoginVerificationMethod.EMAIL,
      challengeMessage: 'Enter the 6-digit code we sent to a***@example.com',
      errorText: null,
    });

    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        pinInputDescriptor: 'input__phone_verification_pin pin',
        challengeText: 'We texted a code to your phone ending in 42',
      }),
    ).toMatchObject({ method: LinkedInLoginVerificationMethod.SMS });

    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        pinInputDescriptor: 'input__phone_verification_pin pin',
        challengeText: 'Enter the code from your authenticator app',
      }),
    ).toMatchObject({
      method: LinkedInLoginVerificationMethod.AUTHENTICATOR_APP,
    });
  });

  it('recognizes app approval and captcha checkpoints', () => {
    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        challengeText: 'Tap Yes on the prompt to sign in.',
        pageText: 'Check your LinkedIn app',
      }),
    ).toEqual({
      kind: 'APP_APPROVAL',
      challengeMessage: 'Tap Yes on the prompt to sign in.',
    });

    expect(
      classifyLinkedInLoginStep({ ...CHECKPOINT_PAGE, hasCaptcha: true }),
    ).toEqual({ kind: 'CAPTCHA' });
  });

  it('flags unknown checkpoints as unsupported but keeps waiting on redirect hops', () => {
    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        pageText: 'Confirm your identity by uploading a photo ID',
      }),
    ).toEqual({ kind: 'UNSUPPORTED' });

    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/feed/',
        hasPasswordInput: false,
      }),
    ).toEqual({ kind: 'PENDING' });
  });

  it('reads screens LinkedIn swaps in place on the login URL', () => {
    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/login/',
        hasPasswordInput: false,
        challengeText: 'Open the LinkedIn app to confirm it is you.',
        pageText: '0 notifications Check your LinkedIn app',
      }).kind,
    ).toBe('APP_APPROVAL');

    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/login/',
        hasPasswordInput: false,
        pinInputDescriptor: 'text one-time-code',
      }).kind,
    ).toBe('VERIFICATION_CODE');
  });

  it('keeps waiting while LinkedIn shows a blank transition screen', () => {
    expect(
      classifyLinkedInLoginStep({
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/login/',
        hasPasswordInput: false,
        pageText: '',
        diagnostics: { ...LOGIN_PAGE.diagnostics, heading: null },
      }),
    ).toEqual({ kind: 'PENDING' });
  });

  it('does not mistake the header notification counter for an app approval prompt', () => {
    expect(
      classifyLinkedInLoginStep({
        ...CHECKPOINT_PAGE,
        pageText: '0 notifications Help us confirm your account details',
      }),
    ).toEqual({ kind: 'UNSUPPORTED' });
  });
});
