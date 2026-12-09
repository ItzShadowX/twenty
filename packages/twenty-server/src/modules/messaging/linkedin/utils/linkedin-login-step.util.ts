import { isNonEmptyString } from '@sniptt/guards';
import { type Page } from 'playwright-core';

import { LinkedInLoginVerificationMethod } from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';

export const LINKEDIN_LOGIN_SUBMIT_MARKER = '__twentyLinkedInLoginSubmitted';

export const LINKEDIN_LOGIN_USERNAME_SELECTOR = '#username';
export const LINKEDIN_LOGIN_PASSWORD_SELECTOR = '#password';
export const LINKEDIN_LOGIN_PIN_INPUT_SELECTOR =
  'input[name="pin"], #input__email_verification_pin, #input__phone_verification_pin, input[autocomplete="one-time-code"]';

const LINKEDIN_LOGIN_CAPTCHA_SELECTOR =
  'iframe[src*="arkoselabs"], iframe[src*="funcaptcha"], iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="captcha"], #captcha-internal, #captchaInternalPath, form#captcha-challenge';
const LINKEDIN_LOGIN_ERROR_SELECTOR =
  '#error-for-username, #error-for-password, .form__label--error, .alert-content, [role="alert"]';

const LOGIN_FLOW_PATH_PREFIXES = [
  '/login',
  '/uas/',
  '/checkpoint',
  '/authwall',
  '/signup',
  '/challenge',
  '/m/login',
];

const APP_APPROVAL_TEXT_PATTERN =
  /linkedin app|notification to your|signed[- ]in devices?|tap yes|approve (this|the) sign[- ]?in|open the app/i;
const AUTHENTICATOR_TEXT_PATTERN = /authenticator|authentication app/i;
const EMAIL_TEXT_PATTERN = /e-?mail/i;
const SMS_TEXT_PATTERN = /phone|sms|text message/i;

export type LinkedInLoginPageSnapshot = {
  url: string;
  hasSessionCookies: boolean;
  hasSubmitMarker: boolean;
  hasPasswordInput: boolean;
  hasCaptcha: boolean;
  pinInputDescriptor: string | null;
  errorText: string | null;
  challengeText: string | null;
  pageText: string;
};

export type LinkedInLoginStep =
  | { kind: 'AUTHENTICATED' }
  | {
      kind: 'VERIFICATION_CODE';
      method: LinkedInLoginVerificationMethod;
      challengeMessage: string | null;
      errorText: string | null;
    }
  | { kind: 'APP_APPROVAL'; challengeMessage: string | null }
  | { kind: 'INVALID_CREDENTIALS'; errorText: string }
  | { kind: 'CAPTCHA' }
  | { kind: 'PENDING' }
  | { kind: 'UNSUPPORTED' };

const getLinkedInPathname = (rawUrl: string): string | null => {
  try {
    const parsed = new URL(rawUrl);
    const hostname = parsed.hostname.toLowerCase();

    if (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com')) {
      return null;
    }

    return parsed.pathname.toLowerCase();
  } catch {
    return null;
  }
};

export const isAuthenticatedLinkedInUrl = (rawUrl: string): boolean => {
  const pathname = getLinkedInPathname(rawUrl);

  return (
    pathname !== null &&
    !LOGIN_FLOW_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
};

const detectVerificationMethod = (
  snapshot: LinkedInLoginPageSnapshot,
): LinkedInLoginVerificationMethod => {
  const descriptor = snapshot.pinInputDescriptor ?? '';
  const challengeText = snapshot.challengeText ?? '';

  if (
    AUTHENTICATOR_TEXT_PATTERN.test(challengeText) ||
    AUTHENTICATOR_TEXT_PATTERN.test(snapshot.pageText)
  ) {
    return LinkedInLoginVerificationMethod.AUTHENTICATOR_APP;
  }

  if (
    EMAIL_TEXT_PATTERN.test(descriptor) ||
    EMAIL_TEXT_PATTERN.test(challengeText)
  ) {
    return LinkedInLoginVerificationMethod.EMAIL;
  }

  if (
    SMS_TEXT_PATTERN.test(descriptor) ||
    SMS_TEXT_PATTERN.test(challengeText)
  ) {
    return LinkedInLoginVerificationMethod.SMS;
  }

  return LinkedInLoginVerificationMethod.UNKNOWN;
};

export const classifyLinkedInLoginStep = (
  snapshot: LinkedInLoginPageSnapshot,
): LinkedInLoginStep => {
  const hasPinInput = snapshot.pinInputDescriptor !== null;

  if (snapshot.hasSessionCookies && !hasPinInput && !snapshot.hasCaptcha) {
    return { kind: 'AUTHENTICATED' };
  }

  // The marker lives on the window, so it disappears once LinkedIn navigates away from the submitted form
  if (snapshot.hasSubmitMarker && !isNonEmptyString(snapshot.errorText)) {
    return { kind: 'PENDING' };
  }

  if (snapshot.hasCaptcha) {
    return { kind: 'CAPTCHA' };
  }

  if (hasPinInput) {
    return {
      kind: 'VERIFICATION_CODE',
      method: detectVerificationMethod(snapshot),
      challengeMessage: snapshot.challengeText,
      errorText: snapshot.errorText,
    };
  }

  const pathname = getLinkedInPathname(snapshot.url);

  if (
    pathname?.startsWith('/checkpoint') === true &&
    APP_APPROVAL_TEXT_PATTERN.test(snapshot.pageText)
  ) {
    return { kind: 'APP_APPROVAL', challengeMessage: snapshot.challengeText };
  }

  if (snapshot.hasPasswordInput && isNonEmptyString(snapshot.errorText)) {
    return { kind: 'INVALID_CREDENTIALS', errorText: snapshot.errorText };
  }

  if (
    snapshot.hasPasswordInput ||
    pathname === null ||
    isAuthenticatedLinkedInUrl(snapshot.url)
  ) {
    return { kind: 'PENDING' };
  }

  return { kind: 'UNSUPPORTED' };
};

export const captureLinkedInLoginPageSnapshot = async (
  page: Page,
  hasSessionCookies: boolean,
): Promise<LinkedInLoginPageSnapshot> => {
  const domState = await page.evaluate(
    ({
      submitMarker,
      passwordSelector,
      pinSelector,
      captchaSelector,
      errorSelector,
    }) => {
      const normalize = (text: string | null | undefined, maxLength: number) =>
        (text ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength);

      const isVisible = (element: Element) =>
        element.getClientRects().length > 0;

      const pinInput = [...document.querySelectorAll(pinSelector)].find(
        isVisible,
      );
      const errorText = [...document.querySelectorAll(errorSelector)]
        .filter(isVisible)
        .map((element) => normalize(element.textContent, 300))
        .find((text) => text.length > 0);

      const container =
        pinInput?.closest('form') ??
        document.querySelector('main') ??
        document.body;
      const heading = normalize(
        container?.querySelector('h1, h2')?.textContent,
        200,
      );
      const paragraph = normalize(
        container?.querySelector('p')?.textContent,
        300,
      );

      return {
        hasSubmitMarker:
          (window as unknown as Record<string, unknown>)[submitMarker] === true,
        hasPasswordInput: [...document.querySelectorAll(passwordSelector)].some(
          isVisible,
        ),
        hasCaptcha: document.querySelector(captchaSelector) !== null,
        pinInputDescriptor: pinInput
          ? normalize(
              [
                pinInput.id,
                pinInput.getAttribute('name'),
                pinInput.getAttribute('aria-label'),
              ].join(' '),
              200,
            ).toLowerCase()
          : null,
        errorText: errorText ?? null,
        challengeText: paragraph || heading || null,
        pageText: normalize(document.body?.innerText, 4000),
      };
    },
    {
      submitMarker: LINKEDIN_LOGIN_SUBMIT_MARKER,
      passwordSelector: LINKEDIN_LOGIN_PASSWORD_SELECTOR,
      pinSelector: LINKEDIN_LOGIN_PIN_INPUT_SELECTOR,
      captchaSelector: LINKEDIN_LOGIN_CAPTCHA_SELECTOR,
      errorSelector: LINKEDIN_LOGIN_ERROR_SELECTOR,
    },
  );

  return { url: page.url(), hasSessionCookies, ...domState };
};
