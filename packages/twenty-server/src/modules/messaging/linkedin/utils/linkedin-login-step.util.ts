import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';
import { type ElementHandle, type Frame, type Page } from 'playwright-core';

import {
  LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
  LINKEDIN_LOGIN_VIEWPORT_WIDTH,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { type LinkedInLoginCaptchaDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-login-captcha.dto';
import { LinkedInLoginVerificationMethod } from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';

// Set on the submitted input: LinkedIn swaps screens in place, so its removal signals the next step
export const LINKEDIN_LOGIN_SUBMITTED_ATTRIBUTE = 'data-twenty-login-submitted';
export const LINKEDIN_LOGIN_CODE_INPUT_ATTRIBUTE = 'data-twenty-code-input';

export const LINKEDIN_LOGIN_USERNAME_SELECTOR =
  '#username, input[autocomplete~="username"], input[type="email"]';
export const LINKEDIN_LOGIN_PASSWORD_SELECTOR =
  '#password, input[type="password"]';
const LINKEDIN_LOGIN_CODE_INPUT_SELECTOR =
  'input[name="pin"], #input__email_verification_pin, #input__phone_verification_pin, input[autocomplete="one-time-code"], input[inputmode="numeric"]';
const LINKEDIN_LOGIN_CODE_INPUT_HINT_PATTERN = 'pin|code|otp|verification';
const LINKEDIN_LOGIN_TEXT_INPUT_TYPES = ['', 'text', 'tel', 'number'];

const LINKEDIN_LOGIN_CAPTCHA_SELECTOR =
  'iframe[src*="arkoselabs"], iframe[src*="funcaptcha"], iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="captcha"], #captcha-internal, #captchaInternalPath, form#captcha-challenge';
const LINKEDIN_LOGIN_CAPTCHA_IFRAME_SELECTOR =
  'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="arkoselabs"], iframe[src*="funcaptcha"], iframe[src*="captcha"]';
const LINKEDIN_LOGIN_CAPTCHA_LOAD_TIMEOUT_MS = 5_000;
const LINKEDIN_LOGIN_ERROR_SELECTOR =
  '#error-for-username, #error-for-password, .form__label--error, .alert-content, [role="alert"], [aria-live="assertive"]';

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
  /linkedin app|notification to your|sent (you )?a notification|push notification|signed[- ]in devices?|tap yes|approve (this|the|your) sign[- ]?in|confirm (it's|it is) you|open the app|check your (phone|device)/i;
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
  diagnostics: {
    heading: string | null;
    visibleInputs: string[];
    buttonLabels: string[];
    frameUrls: string[];
    textSample: string;
  };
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

  // LinkedIn can set li_at before a checkpoint, so the page must have left the login flow too
  if (
    snapshot.hasSessionCookies &&
    isAuthenticatedLinkedInUrl(snapshot.url) &&
    !hasPinInput &&
    !snapshot.hasCaptcha
  ) {
    return { kind: 'AUTHENTICATED' };
  }

  if (snapshot.hasCaptcha) {
    return { kind: 'CAPTCHA' };
  }

  if (snapshot.hasSubmitMarker && !isNonEmptyString(snapshot.errorText)) {
    return { kind: 'PENDING' };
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
    pathname !== null &&
    !isAuthenticatedLinkedInUrl(snapshot.url) &&
    !snapshot.hasPasswordInput &&
    APP_APPROVAL_TEXT_PATTERN.test(snapshot.pageText)
  ) {
    return { kind: 'APP_APPROVAL', challengeMessage: snapshot.challengeText };
  }

  if (snapshot.hasPasswordInput && isNonEmptyString(snapshot.errorText)) {
    return { kind: 'INVALID_CREDENTIALS', errorText: snapshot.errorText };
  }

  const isBlankScreen =
    snapshot.diagnostics.visibleInputs.length === 0 &&
    snapshot.diagnostics.buttonLabels.length === 0 &&
    snapshot.diagnostics.heading === null;

  if (
    snapshot.hasPasswordInput ||
    isBlankScreen ||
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
  const readFrameState = (frame: Frame) =>
    frame.evaluate(
      ({
        submittedAttribute,
        codeInputAttribute,
        passwordSelector,
        codeInputSelector,
        codeInputHintPattern,
        textInputTypes,
        captchaSelector,
        errorSelector,
      }) => {
        const normalize = (
          text: string | null | undefined,
          maxLength: number,
        ) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength);

        const isVisible = (element: Element) =>
          element.getClientRects().length > 0;

        const describeInput = (input: HTMLInputElement) =>
          normalize(
            [
              input.type,
              input.id,
              input.name,
              input.autocomplete,
              input.inputMode,
              input.getAttribute('aria-label'),
              input.placeholder,
            ]
              .map((part) => part ?? '')
              .filter((part) => part.length > 0)
              .join(' '),
            200,
          ).toLowerCase();

        const visibleInputs = [...document.querySelectorAll('input')].filter(
          isVisible,
        );
        const codeInputHint = new RegExp(codeInputHintPattern, 'i');

        const codeInput = visibleInputs.find(
          (input) =>
            textInputTypes.includes(input.getAttribute('type') ?? '') &&
            (input.matches(codeInputSelector) ||
              codeInputHint.test(describeInput(input))),
        );

        for (const element of document.querySelectorAll(
          `[${codeInputAttribute}]`,
        )) {
          if (element !== codeInput) {
            element.removeAttribute(codeInputAttribute);
          }
        }

        codeInput?.setAttribute(codeInputAttribute, 'true');

        const errorText = [...document.querySelectorAll(errorSelector)]
          .filter(isVisible)
          .map((element) => normalize(element.textContent, 300))
          .find((text) => text.length > 0);

        const container =
          codeInput?.closest('form') ??
          document.querySelector('main') ??
          document.body;
        const heading = normalize(
          [...(container?.querySelectorAll('h1, h2') ?? [])].find(isVisible)
            ?.textContent,
          200,
        );
        const paragraph = normalize(
          [...(container?.querySelectorAll('p') ?? [])].find(
            (element) =>
              isVisible(element) && normalize(element.textContent, 1),
          )?.textContent,
          300,
        );

        return {
          hasSubmitMarker: [
            ...document.querySelectorAll(`[${submittedAttribute}]`),
          ].some(isVisible),
          hasPasswordInput: [
            ...document.querySelectorAll(passwordSelector),
          ].some(isVisible),
          // LinkedIn always embeds an invisible reCAPTCHA and parks its challenge frame hidden
          hasCaptcha: [...document.querySelectorAll(captchaSelector)].some(
            (element) =>
              element.checkVisibility({ visibilityProperty: true }) &&
              !(element.getAttribute('src') ?? '').includes('size=invisible'),
          ),
          pinInputDescriptor: codeInput ? describeInput(codeInput) : null,
          errorText: errorText ?? null,
          challengeText: paragraph || heading || null,
          pageText: normalize(document.body?.innerText, 4000),
          diagnostics: {
            heading: heading || null,
            frameUrls: [] as string[],
            textSample: normalize(document.body?.innerText, 160),
            visibleInputs: visibleInputs.map(describeInput).slice(0, 10),
            buttonLabels: [...document.querySelectorAll('button')]
              .filter(isVisible)
              .map((button) => normalize(button.textContent, 40))
              .filter((label) => label.length > 0)
              .slice(0, 10),
          },
        };
      },
      {
        submittedAttribute: LINKEDIN_LOGIN_SUBMITTED_ATTRIBUTE,
        codeInputAttribute: LINKEDIN_LOGIN_CODE_INPUT_ATTRIBUTE,
        passwordSelector: LINKEDIN_LOGIN_PASSWORD_SELECTOR,
        codeInputSelector: LINKEDIN_LOGIN_CODE_INPUT_SELECTOR,
        codeInputHintPattern: LINKEDIN_LOGIN_CODE_INPUT_HINT_PATTERN,
        textInputTypes: LINKEDIN_LOGIN_TEXT_INPUT_TYPES,
        captchaSelector: LINKEDIN_LOGIN_CAPTCHA_SELECTOR,
        errorSelector: LINKEDIN_LOGIN_ERROR_SELECTOR,
      },
    );

  const frames = await getVisibleFrames(page);
  const frameStates = (
    await Promise.all(
      frames.map((frame) => readFrameState(frame).catch(() => null)),
    )
  ).filter(isDefined);

  const [mainState, ...childStates] = frameStates;

  if (!isDefined(mainState)) {
    throw new Error('LinkedIn login page is not readable yet');
  }

  const codeInputState = frameStates.find(
    (state) => state.pinInputDescriptor !== null,
  );

  return {
    url: page.url(),
    hasSessionCookies,
    hasSubmitMarker: frameStates.some((state) => state.hasSubmitMarker),
    hasPasswordInput: frameStates.some((state) => state.hasPasswordInput),
    hasCaptcha: frameStates.some((state) => state.hasCaptcha),
    pinInputDescriptor: codeInputState?.pinInputDescriptor ?? null,
    errorText:
      frameStates.map((state) => state.errorText).find(isDefined) ?? null,
    challengeText:
      codeInputState?.challengeText ??
      frameStates.map((state) => state.challengeText).find(isDefined) ??
      null,
    pageText: frameStates.map((state) => state.pageText).join(' '),
    diagnostics: {
      heading:
        frameStates.map((state) => state.diagnostics.heading).find(isDefined) ??
        null,
      visibleInputs: frameStates.flatMap(
        (state) => state.diagnostics.visibleInputs,
      ),
      buttonLabels: frameStates.flatMap(
        (state) => state.diagnostics.buttonLabels,
      ),
      frameUrls: frames.slice(1).map((frame) => frame.url().slice(0, 120)),
      textSample: [mainState, ...childStates]
        .map((state) => state.diagnostics.textSample)
        .filter((text) => text.length > 0)
        .join(' | ')
        .slice(0, 300),
    },
  };
};

const getVisibleElementBox = async (element: ElementHandle | null) => {
  if (!isDefined(element) || !(await element.isVisible().catch(() => false))) {
    return null;
  }

  const box = await element.boundingBox().catch(() => null);

  return isDefined(box) &&
    box.width > 1 &&
    box.height > 1 &&
    box.x + box.width > 0 &&
    box.y + box.height > 0
    ? box
    : null;
};

// Hidden helper iframes (invisible reCAPTCHA, analytics) would otherwise add phantom inputs and buttons
const getVisibleFrameBox = async (frame: Frame) =>
  getVisibleElementBox(await frame.frameElement().catch(() => null));

const getVisibleFrames = async (page: Page): Promise<Frame[]> => {
  const childFrames = await Promise.all(
    page
      .frames()
      .filter((frame) => frame !== page.mainFrame())
      .map(async (frame) =>
        isDefined(await getVisibleFrameBox(frame)) ? frame : null,
      ),
  );

  return [page.mainFrame(), ...childFrames.filter(isDefined)];
};

export const captureLinkedInLoginCaptcha = async (
  page: Page,
): Promise<LinkedInLoginCaptchaDTO | null> => {
  // Match on the src attribute: a child frame reports about:blank until its navigation commits
  const iframes = await page
    .locator(LINKEDIN_LOGIN_CAPTCHA_IFRAME_SELECTOR)
    .elementHandles()
    .catch(() => []);
  const boxes = (await Promise.all(iframes.map(getVisibleElementBox))).filter(
    isDefined,
  );

  // An iframe gets its size before its content paints; capturing then yields a blank box
  await Promise.all(
    iframes.map(async (iframe) => {
      const frame = await iframe.contentFrame().catch(() => null);

      await frame
        ?.waitForLoadState('load', {
          timeout: LINKEDIN_LOGIN_CAPTCHA_LOAD_TIMEOUT_MS,
        })
        .catch(() => undefined);
    }),
  );

  if (boxes.length === 0) {
    return null;
  }

  const viewport = page.viewportSize() ?? {
    width: LINKEDIN_LOGIN_VIEWPORT_WIDTH,
    height: LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
  };
  const left = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.x))));
  const top = Math.max(0, Math.floor(Math.min(...boxes.map((box) => box.y))));
  const right = Math.min(
    viewport.width,
    Math.ceil(Math.max(...boxes.map((box) => box.x + box.width))),
  );
  const bottom = Math.min(
    viewport.height,
    Math.ceil(Math.max(...boxes.map((box) => box.y + box.height))),
  );

  if (right - left < 2 || bottom - top < 2) {
    return null;
  }

  const clip = { x: left, y: top, width: right - left, height: bottom - top };
  const image = await page.screenshot({ clip, type: 'jpeg', quality: 85 });

  return {
    image: `data:image/jpeg;base64,${image.toString('base64')}`,
    left: clip.x,
    top: clip.y,
    width: clip.width,
    height: clip.height,
  };
};

export const findLinkedInLoginCodeInput = async (page: Page) => {
  for (const frame of await getVisibleFrames(page)) {
    const codeInput = frame
      .locator(`[${LINKEDIN_LOGIN_CODE_INPUT_ATTRIBUTE}]`)
      .filter({ visible: true })
      .first();

    if ((await codeInput.count()) > 0) {
      return codeInput;
    }
  }

  return null;
};
