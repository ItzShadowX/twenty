import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';

import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import {
  type Browser,
  type BrowserContext,
  chromium,
  type Locator,
  type Page,
} from 'playwright-core';
import { type APP_LOCALES, SOURCE_LOCALE } from 'twenty-shared/translations';
import { ConnectedAccountProvider } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { I18nService } from 'src/engine/core-modules/i18n/i18n.service';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  LINKEDIN_COMPANION_COOKIE_NAMES,
  LINKEDIN_DEFAULT_USER_AGENT,
  LINKEDIN_LOGIN_BROWSER_IDLE_SHUTDOWN_MS,
  LINKEDIN_LOGIN_FINISHED_RETENTION_MS,
  LINKEDIN_LOGIN_MAX_GLOBAL_SESSIONS,
  LINKEDIN_LOGIN_MAX_SESSIONS_PER_WORKSPACE,
  LINKEDIN_LOGIN_PAGE_LOAD_TIMEOUT_MS,
  LINKEDIN_LOGIN_SESSION_TTL_MS,
  LINKEDIN_LOGIN_STEP_POLL_INTERVAL_MS,
  LINKEDIN_LOGIN_STEP_TIMEOUT_MS,
  LINKEDIN_LOGIN_TYPING_DELAY_MS,
  LINKEDIN_LOGIN_URL,
  LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
  LINKEDIN_LOGIN_VIEWPORT_WIDTH,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { type LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { type LinkedInLoginCaptchaDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-login-captcha.dto';
import { type LinkedInLoginSessionDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-login-session.dto';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import { LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';
import {
  LinkedInLoginSessionStatus,
  type LinkedInLoginVerificationMethod,
} from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';
import {
  captureLinkedInLoginPageSnapshot,
  captureLinkedInLoginCaptcha,
  classifyLinkedInLoginStep,
  findLinkedInLoginCodeInput,
  LINKEDIN_LOGIN_PASSWORD_SELECTOR,
  LINKEDIN_LOGIN_SUBMITTED_ATTRIBUTE,
  LINKEDIN_LOGIN_USERNAME_SELECTOR,
  type LinkedInLoginPageSnapshot,
  type LinkedInLoginStep,
} from 'src/modules/messaging/linkedin/utils/linkedin-login-step.util';
import {
  isValidLinkedInQueryId,
  parseAndValidateProxyUrlSync,
  safeDecodeURIComponent,
  validateProxyUrlSsrfOrThrow,
} from 'src/modules/messaging/linkedin/utils/linkedin-proxy-validation.util';

const SYSTEM_CHROMIUM_CANDIDATE_PATHS = [
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
];

// Unrecognized pages are often redirect hops, so only give up once one stays put
const UNSUPPORTED_STEP_CONFIRMATION_POLLS = 15;
const SUBMIT_BUTTON_FALLBACK_DELAY_MS = 3_000;
const SUBMIT_BUTTON_LABEL_PATTERN = /^(sign in|submit|verify|continue|next)$/i;
const CAPTCHA_CLICK_SETTLE_DELAY_MS = 700;
const CAPTCHA_CAPTURE_ATTEMPTS = 15;
const BUSY_SESSION_WAIT_MS = 3_000;
const REMOTE_BROWSER_CONNECT_TIMEOUT_MS = 15_000;

export const resolveChromiumExecutablePath = (
  env: NodeJS.ProcessEnv = process.env,
  fileExists: (path: string) => boolean = existsSync,
  playwrightExecutablePath?: () => string,
): string | undefined => {
  const configuredPath =
    env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim() ||
    env.CHROMIUM_PATH?.trim();

  if (isNonEmptyString(configuredPath) && fileExists(configuredPath)) {
    return configuredPath;
  }

  try {
    const defaultPath =
      playwrightExecutablePath?.() ??
      (typeof chromium.executablePath === 'function'
        ? chromium.executablePath()
        : '');

    if (isNonEmptyString(defaultPath) && fileExists(defaultPath)) {
      return undefined;
    }
  } catch {
    // Fall through to system Chromium detection
  }

  for (const candidatePath of SYSTEM_CHROMIUM_CANDIDATE_PATHS) {
    if (fileExists(candidatePath)) {
      return candidatePath;
    }
  }

  return isNonEmptyString(configuredPath) ? configuredPath : undefined;
};

const CHROMIUM_ENVIRONMENT_VARIABLE_NAMES = [
  'PATH',
  'HOME',
  'TMPDIR',
  'TZ',
  'LANG',
  'LC_ALL',
  'FONTCONFIG_PATH',
];

// The browser renders third-party pages, so it never inherits server secrets.
export const buildChromiumEnvironment = (
  env: NodeJS.ProcessEnv,
): Record<string, string> =>
  Object.fromEntries(
    CHROMIUM_ENVIRONMENT_VARIABLE_NAMES.flatMap((name) => {
      const value = env[name];

      return isNonEmptyString(value) ? [[name, value]] : [];
    }),
  );

export const isChromiumSandboxUnavailableError = (error: unknown): boolean =>
  /no usable sandbox|sandbox_host_linux|namespace|setuid sandbox|zygote/i.test(
    error instanceof Error ? error.message : String(error),
  );

export const deriveClientHintsFromUserAgent = (
  userAgent: string,
): { secChUa: string; secChUaPlatform: string } => {
  const chromeMatch = userAgent.match(/Chrome\/(\d+)/i);
  const chromeMajor = chromeMatch?.[1] ?? '135';
  const secChUa = `"Google Chrome";v="${chromeMajor}", "Not-A.Brand";v="8", "Chromium";v="${chromeMajor}"`;

  const secChUaPlatform = /Macintosh|Mac OS X/i.test(userAgent)
    ? '"macOS"'
    : /Linux/i.test(userAgent) && !/Android/i.test(userAgent)
      ? '"Linux"'
      : '"Windows"';

  return { secChUa, secChUaPlatform };
};

export const classifyBrowserLaunchError = (
  rawMessage: string,
  hasProxy: boolean,
): LinkedInChannelException => {
  if (
    /Executable doesn't exist|ENOENT|cannot open shared object|error while loading shared libraries|Failed to launch|browserType\.launch/i.test(
      rawMessage,
    )
  ) {
    return new LinkedInChannelException(
      `Chromium binary is unavailable on server: ${rawMessage}`,
      LinkedInChannelExceptionCode.API_ERROR,
      {
        userFriendlyMessage: msg`Chromium is not installed or could not be launched on the server. Install Chromium (or set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH) and try again.`,
      },
    );
  }

  if (
    hasProxy &&
    /ERR_PROXY_CONNECTION_FAILED|ERR_TUNNEL_CONNECTION_FAILED|ERR_PROXY_AUTH_UNSUPPORTED|ERR_INVALID_AUTH_CREDENTIALS|407|ERR_TIMED_OUT|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED/i.test(
      rawMessage,
    )
  ) {
    return new LinkedInChannelException(
      `Proxy connection failed during LinkedIn sign-in: ${rawMessage}`,
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Could not reach LinkedIn through your configured proxy. Verify the proxy host, port, and credentials using Test Proxy, then try again.`,
      },
    );
  }

  if (
    /Timeout|ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED/i.test(
      rawMessage,
    )
  ) {
    return new LinkedInChannelException(
      `Timed out loading LinkedIn login page: ${rawMessage}`,
      LinkedInChannelExceptionCode.API_ERROR,
      {
        userFriendlyMessage: msg`Timed out reaching LinkedIn. Check server network connectivity (or proxy speed) and try again.`,
      },
    );
  }

  return new LinkedInChannelException(
    `LinkedIn sign-in failed: ${rawMessage}`,
    LinkedInChannelExceptionCode.API_ERROR,
    {
      userFriendlyMessage: msg`Could not sign in to LinkedIn right now. Ensure Chromium is installed on the server and your proxy (if configured) is reachable.`,
    },
  );
};

type PlaywrightProxyConfig = {
  server: string;
  username?: string;
  password?: string;
};

type LinkedInLoginChannelSettings = {
  displayName?: string;
  dailySendLimit?: number;
  hourlySendLimit?: number;
  dailyNewConversationLimit?: number;
  isWarmupEnabled?: boolean;
  pollIntervalMinutes?: number;
  activeHoursEnabled?: boolean;
  activeHoursStart?: number;
  activeHoursEnd?: number;
  timezone?: string;
};

type ActiveLoginSession = {
  sessionId: string;
  workspaceId: string;
  userWorkspaceId: string;
  existingChannelId?: string;
  channelSettings: LinkedInLoginChannelSettings;
  proxyUrl?: string;
  clearProxy?: boolean;
  userAgent: string;
  secChUa: string;
  secChUaPlatform: string;
  conversationsQueryId?: string;
  messagesQueryId?: string;
  status: LinkedInLoginSessionStatus;
  verificationMethod: LinkedInLoginVerificationMethod | null;
  challengeMessage: string | null;
  captcha: LinkedInLoginCaptchaDTO | null;
  expiresAtMs: number;
  // Plain strings are LinkedIn's own wording, shown as-is
  errorMessage: LoginErrorMessage | null;
  channel: LinkedInChannelDTO | null;
  context: BrowserContext | null;
  page: Page | null;
  expirationTimer: NodeJS.Timeout | null;
  evictionTimer: NodeJS.Timeout | null;
  isBusy: boolean;
};

type LinkedInLoginLocale = keyof typeof APP_LOCALES;

export type StartLinkedInLoginSessionParams = LinkedInLoginChannelSettings & {
  locale?: LinkedInLoginLocale;
  workspaceId: string;
  userWorkspaceId: string;
  emailOrPhone: string;
  password: string;
  existingChannelId?: string;
  proxyUrl?: string;
  clearProxy?: boolean;
  userAgent?: string;
};

const LIVE_SESSION_STATUSES = new Set<LinkedInLoginSessionStatus>([
  LinkedInLoginSessionStatus.SIGNING_IN,
  LinkedInLoginSessionStatus.CAPTCHA_REQUIRED,
  LinkedInLoginSessionStatus.VERIFICATION_CODE_REQUIRED,
  LinkedInLoginSessionStatus.APP_APPROVAL_REQUIRED,
]);

const LOGIN_STEP_FAILURE_MESSAGES = {
  INVALID_CREDENTIALS: msg`LinkedIn did not accept that email or password. Check them and try again.`,
  CAPTCHA: msg`LinkedIn showed a security check that Twenty could not display. Please try again.`,
  UNSUPPORTED: msg`LinkedIn asked for an extra security step Twenty does not support yet. Sign in once on linkedin.com to clear it, then try again.`,
  PENDING: msg`LinkedIn did not respond to the sign-in. Test your proxy, wait a minute, and try again.`,
};

const ALLOWED_LOGIN_REQUEST_HOST_SUFFIXES = [
  'linkedin.com',
  'licdn.com',
  'google.com',
  'gstatic.com',
  'googleapis.com',
  'recaptcha.net',
  'hcaptcha.com',
  'arkoselabs.com',
  'funcaptcha.com',
];

// Keeps the server-side browser on LinkedIn and its captcha providers, away from internal hosts
export const isAllowedLoginRequestUrl = (rawUrl: string): boolean => {
  if (
    rawUrl.startsWith('data:') ||
    rawUrl.startsWith('blob:') ||
    rawUrl === 'about:blank'
  ) {
    return true;
  }

  try {
    const parsed = new URL(rawUrl);
    const hostname = parsed.hostname.toLowerCase();

    return (
      parsed.protocol === 'https:' &&
      ALLOWED_LOGIN_REQUEST_HOST_SUFFIXES.some(
        (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
      )
    );
  } catch {
    return false;
  }
};

// Playwright appends a call log to action errors, and for typing it contains the typed text
const describeError = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).split(
    /\r?\n\s*Call log:/,
  )[0];

const typeIntoInput = async (input: Locator, text: string): Promise<void> => {
  try {
    await input.pressSequentially(text, {
      delay: LINKEDIN_LOGIN_TYPING_DELAY_MS,
    });
  } catch {
    throw new Error('Could not type into the LinkedIn sign-in form');
  }
};

type LoginErrorMessage = MessageDescriptor | string;

const wait = (delayMs: number) =>
  new Promise((resolve) => setTimeout(resolve, delayMs));

// Chromium resolves the proxy host again on connect, so plain-HTTP proxies are
// pinned to the address that passed the SSRF check to defeat DNS rebinding.
// HTTPS proxies keep the hostname because their certificate must match it.
export const parsePlaywrightProxyConfig = (
  proxyUrl: string,
  pinnedAddress?: string,
): PlaywrightProxyConfig => {
  const parsed = parseAndValidateProxyUrlSync(proxyUrl);

  const portSuffix = isNonEmptyString(parsed.port) ? `:${parsed.port}` : '';
  const host =
    parsed.protocol === 'http:' && isNonEmptyString(pinnedAddress)
      ? pinnedAddress.includes(':')
        ? `[${pinnedAddress}]`
        : pinnedAddress
      : parsed.hostname;
  const server = `${parsed.protocol}//${host}${portSuffix}`;

  const decodedUsername = isNonEmptyString(parsed.username)
    ? (safeDecodeURIComponent(parsed.username) ?? parsed.username)
    : undefined;
  const decodedPassword = isNonEmptyString(parsed.password)
    ? (safeDecodeURIComponent(parsed.password) ?? parsed.password)
    : undefined;

  return {
    server,
    ...(isNonEmptyString(decodedUsername) ? { username: decodedUsername } : {}),
    ...(isNonEmptyString(decodedPassword) ? { password: decodedPassword } : {}),
  };
};

export const extractLinkedInQueryIdsFromUrl = (
  rawUrl: string,
): { conversationsQueryId?: string; messagesQueryId?: string } => {
  try {
    const parsed = new URL(rawUrl);
    const hostname = parsed.hostname.toLowerCase();

    if (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com')) {
      return {};
    }

    if (!parsed.pathname.includes('voyagerMessagingGraphQL/graphql')) {
      return {};
    }

    const queryId = parsed.searchParams.get('queryId')?.trim();

    if (!isNonEmptyString(queryId)) {
      return {};
    }

    if (isValidLinkedInQueryId(queryId, 'messengerConversations.')) {
      return { conversationsQueryId: queryId };
    }

    if (isValidLinkedInQueryId(queryId, 'messengerMessages.')) {
      return { messagesQueryId: queryId };
    }

    return {};
  } catch {
    return {};
  }
};

@Injectable()
export class LinkedInBrowserLoginService implements OnModuleDestroy {
  private readonly logger = new Logger(LinkedInBrowserLoginService.name);
  private readonly sessions = new Map<string, ActiveLoginSession>();
  private browserPromise: Promise<Browser> | null = null;
  private browserIdleTimer: NodeJS.Timeout | null = null;

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly linkedInChannelMetadataService: LinkedInChannelMetadataService,
    private readonly i18nService: I18nService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    const closePromises = [...this.sessions.values()].map((session) => {
      if (isDefined(session.evictionTimer)) {
        clearTimeout(session.evictionTimer);
        session.evictionTimer = null;
      }

      return this.closeSessionBrowser(session);
    });

    await Promise.allSettled(closePromises);
    this.sessions.clear();
    await this.shutdownBrowser();
  }

  async startSession({
    locale,
    workspaceId,
    userWorkspaceId,
    emailOrPhone,
    password,
    existingChannelId,
    proxyUrl,
    clearProxy,
    userAgent,
    ...channelSettings
  }: StartLinkedInLoginSessionParams): Promise<LinkedInLoginSessionDTO> {
    this.enforceSessionLimitsOrThrow(workspaceId);

    const trimmedUserAgent = userAgent?.trim();
    const resolvedUserAgent = isNonEmptyString(trimmedUserAgent)
      ? trimmedUserAgent
      : LINKEDIN_DEFAULT_USER_AGENT;
    const trimmedProxyUrl = proxyUrl?.trim();
    const trimmedDisplayName = channelSettings.displayName?.trim();

    const session: ActiveLoginSession = {
      sessionId: randomUUID(),
      workspaceId,
      userWorkspaceId,
      existingChannelId,
      channelSettings: {
        ...channelSettings,
        displayName: isNonEmptyString(trimmedDisplayName)
          ? trimmedDisplayName
          : undefined,
      },
      proxyUrl:
        clearProxy !== true && isNonEmptyString(trimmedProxyUrl)
          ? trimmedProxyUrl
          : undefined,
      clearProxy: clearProxy === true ? true : undefined,
      userAgent: resolvedUserAgent,
      ...deriveClientHintsFromUserAgent(resolvedUserAgent),
      status: LinkedInLoginSessionStatus.SIGNING_IN,
      verificationMethod: null,
      challengeMessage: null,
      captcha: null,
      expiresAtMs: Date.now() + LINKEDIN_LOGIN_SESSION_TTL_MS,
      errorMessage: null,
      channel: null,
      context: null,
      page: null,
      expirationTimer: null,
      evictionTimer: null,
      isBusy: true,
    };

    // Reserve the concurrency slot before any await
    this.sessions.set(session.sessionId, session);

    try {
      if (isDefined(existingChannelId)) {
        await this.inheritExistingChannelOptions(session, {
          hasExplicitUserAgent: isNonEmptyString(trimmedUserAgent),
        });
      }

      const page = await this.openLoginPage(session);

      // LinkedIn renders a hidden duplicate of the login form
      const usernameInput = page
        .locator(LINKEDIN_LOGIN_USERNAME_SELECTOR)
        .filter({ visible: true })
        .first();
      const passwordInput = page
        .locator(LINKEDIN_LOGIN_PASSWORD_SELECTOR)
        .filter({ visible: true })
        .first();

      await usernameInput.waitFor({
        state: 'visible',
        timeout: LINKEDIN_LOGIN_PAGE_LOAD_TIMEOUT_MS,
      });
      await typeIntoInput(usernameInput, emailOrPhone.trim());
      await typeIntoInput(passwordInput, password);
      await this.submitFromInput(passwordInput);

      const step = await this.waitForLoginStep(session);

      await this.applyLoginStep(session, step);

      if (LIVE_SESSION_STATUSES.has(session.status)) {
        session.expirationTimer = setTimeout(
          () => {
            void this.expireSession(session);
          },
          Math.max(0, session.expiresAtMs - Date.now()),
        );
      }

      return this.toDTO(session, locale);
    } catch (error) {
      await this.closeSessionBrowser(session);
      this.sessions.delete(session.sessionId);

      if (error instanceof LinkedInChannelException) {
        throw error;
      }

      const rawMessage = describeError(error);

      this.logger.warn(`LinkedIn sign-in failed: ${rawMessage}`);

      throw classifyBrowserLaunchError(rawMessage, isDefined(session.proxyUrl));
    } finally {
      session.isBusy = false;
    }
  }

  async submitVerificationCode({
    sessionId,
    workspaceId,
    userWorkspaceId,
    code,
    locale,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
    code: string;
    locale?: LinkedInLoginLocale;
  }): Promise<LinkedInLoginSessionDTO> {
    const session = this.getOwnedSessionOrThrow({
      sessionId,
      workspaceId,
      userWorkspaceId,
    });

    if (
      session.status !== LinkedInLoginSessionStatus.VERIFICATION_CODE_REQUIRED
    ) {
      return this.toDTO(session, locale);
    }

    if (session.isBusy || !isDefined(session.page)) {
      throw new LinkedInChannelException(
        'LinkedIn login session is busy',
        LinkedInChannelExceptionCode.INVALID_INPUT,
        {
          userFriendlyMessage: msg`LinkedIn is still processing the previous step. Please wait a moment and try again.`,
        },
      );
    }

    const page = session.page;

    session.isBusy = true;
    session.errorMessage = null;

    try {
      const codeInput = await findLinkedInLoginCodeInput(page);

      if (!isDefined(codeInput)) {
        await this.failSession(
          session,
          msg`LinkedIn no longer shows the verification code field. Please start over.`,
        );

        return this.toDTO(session, locale);
      }

      await codeInput.fill('');
      await typeIntoInput(codeInput, code.trim());
      await this.submitFromInput(codeInput);

      const step = await this.waitForLoginStep(session);

      await this.applyLoginStep(session, step);
    } catch (error) {
      if (error instanceof LinkedInChannelException) {
        throw error;
      }

      this.logger.warn(
        `LinkedIn verification code submission failed: ${describeError(error)}`,
      );
      await this.failSession(
        session,
        msg`LinkedIn did not respond to the verification code. Please start over.`,
      );
    } finally {
      session.isBusy = false;
    }

    return this.toDTO(session, locale);
  }

  async getSessionState({
    sessionId,
    workspaceId,
    userWorkspaceId,
    locale,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
    locale?: LinkedInLoginLocale;
  }): Promise<LinkedInLoginSessionDTO> {
    const session = this.getOwnedSessionOrThrow({
      sessionId,
      workspaceId,
      userWorkspaceId,
    });

    if (session.isBusy || !isDefined(session.page)) {
      return this.toDTO(session, locale);
    }

    if (session.status === LinkedInLoginSessionStatus.APP_APPROVAL_REQUIRED) {
      session.isBusy = true;

      try {
        const { step } = await this.readLoginStep(session);

        // Redirect hops after approval often look unsupported for a moment; the TTL bounds the wait
        if (
          step.kind !== 'PENDING' &&
          step.kind !== 'APP_APPROVAL' &&
          step.kind !== 'UNSUPPORTED'
        ) {
          await this.applyLoginStep(session, step);
        }
      } catch (error) {
        this.logger.debug(
          `LinkedIn app approval check failed: ${describeError(error)}`,
        );
      } finally {
        session.isBusy = false;
      }
    }

    if (session.status === LinkedInLoginSessionStatus.CAPTCHA_REQUIRED) {
      session.isBusy = true;

      try {
        await this.refreshCaptchaStep(session);
      } catch (error) {
        this.logger.debug(
          `LinkedIn security check refresh failed: ${describeError(error)}`,
        );
      } finally {
        session.isBusy = false;
      }

      this.resumeSignInAfterCaptcha(session);
    }

    return this.toDTO(session, locale);
  }

  async clickCaptcha({
    sessionId,
    workspaceId,
    userWorkspaceId,
    x,
    y,
    locale,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
    x: number;
    y: number;
    locale?: LinkedInLoginLocale;
  }): Promise<LinkedInLoginSessionDTO> {
    const session = this.getOwnedSessionOrThrow({
      sessionId,
      workspaceId,
      userWorkspaceId,
    });

    // A state poll may hold the page for a moment; the click should land right after it
    const waitDeadline = Date.now() + BUSY_SESSION_WAIT_MS;

    while (session.isBusy && Date.now() < waitDeadline) {
      await wait(100);
    }

    const captcha = session.captcha;

    if (
      session.status !== LinkedInLoginSessionStatus.CAPTCHA_REQUIRED ||
      session.isBusy ||
      !isDefined(session.page) ||
      !isDefined(captcha) ||
      x < captcha.left ||
      x > captcha.left + captcha.width ||
      y < captcha.top ||
      y > captcha.top + captcha.height
    ) {
      return this.toDTO(session, locale);
    }

    const page = session.page;

    session.isBusy = true;

    try {
      await page.mouse.move(x, y, { steps: 8 });
      await page.mouse.click(x, y, { delay: 60 });
      await wait(CAPTCHA_CLICK_SETTLE_DELAY_MS);
      await this.refreshCaptchaStep(session);
    } catch (error) {
      this.logger.debug(
        `LinkedIn security check click failed: ${describeError(error)}`,
      );
    } finally {
      session.isBusy = false;
    }

    this.resumeSignInAfterCaptcha(session);

    return this.toDTO(session, locale);
  }

  async cancelSession({
    sessionId,
    workspaceId,
    userWorkspaceId,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
  }): Promise<boolean> {
    const session = this.sessions.get(sessionId);

    if (
      !isDefined(session) ||
      session.workspaceId !== workspaceId ||
      session.userWorkspaceId !== userWorkspaceId
    ) {
      return true;
    }

    session.status = LinkedInLoginSessionStatus.CANCELLED;
    await this.closeSessionBrowser(session);
    this.sessions.delete(sessionId);

    return true;
  }

  private async refreshCaptchaStep(session: ActiveLoginSession): Promise<void> {
    const { step, snapshot } = await this.readLoginStep(session);

    // An unreadable page usually means the challenge frame is re-rendering, not that it was solved
    if (!isDefined(snapshot)) {
      return;
    }

    if (step.kind === 'CAPTCHA') {
      return this.showCaptcha(session);
    }

    // Solved: LinkedIn is now processing the sign-in, so keep waiting like after the password
    if (step.kind === 'PENDING' || step.kind === 'UNSUPPORTED') {
      session.status = LinkedInLoginSessionStatus.SIGNING_IN;

      return;
    }

    await this.applyLoginStep(session, step);
  }

  private resumeSignInAfterCaptcha(session: ActiveLoginSession): void {
    if (
      session.status !== LinkedInLoginSessionStatus.SIGNING_IN ||
      session.isBusy
    ) {
      return;
    }

    session.isBusy = true;

    void (async () => {
      try {
        const step = await this.waitForLoginStep(session);

        await this.applyLoginStep(session, step);
      } catch (error) {
        this.logger.warn(
          `LinkedIn sign-in failed after the security check: ${describeError(error)}`,
        );

        if (LIVE_SESSION_STATUSES.has(session.status)) {
          await this.failSession(session, LOGIN_STEP_FAILURE_MESSAGES.PENDING);
        }
      } finally {
        session.isBusy = false;
      }
    })();
  }

  private async showCaptcha(session: ActiveLoginSession): Promise<void> {
    let captcha: LinkedInLoginCaptchaDTO | null = null;

    // The challenge iframe is detected as soon as it is inserted, often before it has a size
    for (
      let attempt = 0;
      attempt < CAPTCHA_CAPTURE_ATTEMPTS && isDefined(session.page);
      attempt++
    ) {
      captcha = await captureLinkedInLoginCaptcha(session.page).catch(
        (error) => {
          this.logger.warn(
            `LinkedIn security check capture failed: ${describeError(error)}`,
          );

          return null;
        },
      );

      if (
        isDefined(captcha) ||
        session.status === LinkedInLoginSessionStatus.CAPTCHA_REQUIRED
      ) {
        break;
      }

      await wait(LINKEDIN_LOGIN_STEP_POLL_INTERVAL_MS);
    }

    if (!isDefined(captcha)) {
      // The challenge frame re-renders between rounds; keep the last image until it is back
      if (
        session.status === LinkedInLoginSessionStatus.CAPTCHA_REQUIRED &&
        isDefined(session.captcha)
      ) {
        return;
      }

      return this.failSession(session, LOGIN_STEP_FAILURE_MESSAGES.CAPTCHA);
    }

    session.status = LinkedInLoginSessionStatus.CAPTCHA_REQUIRED;
    session.captcha = captcha;
    session.verificationMethod = null;
    session.challengeMessage = null;
    session.errorMessage = null;
  }

  private async inheritExistingChannelOptions(
    session: ActiveLoginSession,
    { hasExplicitUserAgent }: { hasExplicitUserAgent: boolean },
  ): Promise<void> {
    const existingChannel = await this.messageChannelRepository.findOne({
      where: {
        id: session.existingChannelId,
        workspaceId: session.workspaceId,
      },
      relations: { connectedAccount: true },
    });

    if (
      !isDefined(existingChannel) ||
      !isDefined(existingChannel.connectedAccount) ||
      existingChannel.connectedAccount.provider !==
        ConnectedAccountProvider.LINKEDIN
    ) {
      throw new LinkedInChannelException(
        `LinkedIn channel ${session.existingChannelId} not found`,
        LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      );
    }

    const existingOptions = this.credentialsService.buildClientOptions(
      existingChannel.connectedAccount,
    );

    if (
      session.clearProxy !== true &&
      !isDefined(session.proxyUrl) &&
      isDefined(existingOptions.proxyUrl)
    ) {
      session.proxyUrl = existingOptions.proxyUrl;
    }

    if (!hasExplicitUserAgent && isDefined(existingOptions.userAgent)) {
      session.userAgent = existingOptions.userAgent;
      Object.assign(
        session,
        deriveClientHintsFromUserAgent(existingOptions.userAgent),
      );
    }
  }

  private async openLoginPage(session: ActiveLoginSession): Promise<Page> {
    let playwrightProxy: PlaywrightProxyConfig | undefined;

    if (isDefined(session.proxyUrl)) {
      const { resolvedAddress } = await validateProxyUrlSsrfOrThrow(
        session.proxyUrl,
      );

      playwrightProxy = parsePlaywrightProxyConfig(
        session.proxyUrl,
        resolvedAddress,
      );
    }

    const browser = await this.getBrowser();

    const context = await browser.newContext({
      viewport: {
        width: LINKEDIN_LOGIN_VIEWPORT_WIDTH,
        height: LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
      },
      userAgent: session.userAgent,
      extraHTTPHeaders: {
        'sec-ch-ua': session.secChUa,
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': session.secChUaPlatform,
      },
      locale: 'en-US',
      ...(isDefined(playwrightProxy) ? { proxy: playwrightProxy } : {}),
    });

    session.context = context;

    await context.route('**/*', (route) =>
      isAllowedLoginRequestUrl(route.request().url())
        ? route.continue()
        : route.abort('blockedbyclient'),
    );

    const page = await context.newPage();

    session.page = page;

    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
    });

    page.on('request', (request) => {
      const detected = extractLinkedInQueryIdsFromUrl(request.url());

      if (isDefined(detected.conversationsQueryId)) {
        session.conversationsQueryId = detected.conversationsQueryId;
      }

      if (isDefined(detected.messagesQueryId)) {
        session.messagesQueryId = detected.messagesQueryId;
      }
    });

    await page.goto(LINKEDIN_LOGIN_URL, {
      waitUntil: 'domcontentloaded',
      timeout: LINKEDIN_LOGIN_PAGE_LOAD_TIMEOUT_MS,
    });

    return page;
  }

  // The sandbox needs unprivileged user namespaces, which default Docker
  // seccomp profiles deny, so fall back rather than break LinkedIn sign-in.
  private async launchChromium(
    executablePath: string | undefined,
  ): Promise<Browser> {
    const launchOptions = {
      headless: true,
      ...(isDefined(executablePath) ? { executablePath } : {}),
      env: buildChromiumEnvironment(process.env),
      args: [
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
      ],
    };

    try {
      return await chromium.launch({ ...launchOptions, chromiumSandbox: true });
    } catch (error) {
      if (!isChromiumSandboxUnavailableError(error)) {
        throw error;
      }

      this.logger.warn(
        'Chromium sandbox is unavailable on this host; launching LinkedIn sign-in without it',
      );

      return chromium.launch({ ...launchOptions, chromiumSandbox: false });
    }
  }

  private async connectRemoteBrowser(endpoint: string): Promise<Browser> {
    try {
      return await chromium.connect(endpoint, {
        timeout: REMOTE_BROWSER_CONNECT_TIMEOUT_MS,
      });
    } catch (error) {
      const rawMessage = describeError(error)
        .split(endpoint)
        .join('<LINKEDIN_BROWSER_WS_ENDPOINT>');

      throw new LinkedInChannelException(
        `LinkedIn sign-in browser is unreachable: ${rawMessage}`,
        LinkedInChannelExceptionCode.API_ERROR,
        {
          userFriendlyMessage: msg`The LinkedIn sign-in browser service is unavailable. Try again later or contact your administrator.`,
        },
      );
    }
  }

  private async getBrowser(): Promise<Browser> {
    if (isDefined(this.browserIdleTimer)) {
      clearTimeout(this.browserIdleTimer);
      this.browserIdleTimer = null;
    }

    if (!isDefined(this.browserPromise)) {
      const remoteEndpoint = process.env.LINKEDIN_BROWSER_WS_ENDPOINT?.trim();

      const launchPromise = (
        isNonEmptyString(remoteEndpoint)
          ? this.connectRemoteBrowser(remoteEndpoint)
          : this.launchChromium(resolveChromiumExecutablePath())
      ).then((browser) => {
        browser.on('disconnected', () => {
          if (this.browserPromise === launchPromise) {
            this.browserPromise = null;
          }

          this.handleBrowserDisconnected();
        });

        return browser;
      });

      this.browserPromise = launchPromise;
      launchPromise.catch(() => {
        if (this.browserPromise === launchPromise) {
          this.browserPromise = null;
        }
      });
    }

    return this.browserPromise;
  }

  private handleBrowserDisconnected(): void {
    for (const session of this.sessions.values()) {
      if (!LIVE_SESSION_STATUSES.has(session.status)) {
        continue;
      }

      session.context = null;
      session.page = null;

      if (session.status !== LinkedInLoginSessionStatus.SIGNING_IN) {
        void this.failSession(
          session,
          msg`The LinkedIn sign-in session was interrupted. Please try again.`,
        );
      }
    }
  }

  private scheduleBrowserIdleShutdown(): void {
    const hasOpenContext = [...this.sessions.values()].some((session) =>
      isDefined(session.context),
    );

    if (
      hasOpenContext ||
      !isDefined(this.browserPromise) ||
      isDefined(this.browserIdleTimer)
    ) {
      return;
    }

    this.browserIdleTimer = setTimeout(() => {
      this.browserIdleTimer = null;
      void this.shutdownBrowser();
    }, LINKEDIN_LOGIN_BROWSER_IDLE_SHUTDOWN_MS);
  }

  private async shutdownBrowser(): Promise<void> {
    if (isDefined(this.browserIdleTimer)) {
      clearTimeout(this.browserIdleTimer);
      this.browserIdleTimer = null;
    }

    const browserPromise = this.browserPromise;

    this.browserPromise = null;

    if (!isDefined(browserPromise)) {
      return;
    }

    const browser = await browserPromise.catch(() => null);

    await browser?.close().catch(() => undefined);
  }

  private async submitFromInput(input: Locator): Promise<void> {
    await input.evaluate((element, attribute) => {
      element.setAttribute(attribute, 'true');
    }, LINKEDIN_LOGIN_SUBMITTED_ATTRIBUTE);
    await input.press('Enter');
  }

  private async clickSubmitButtonIfStillPending(page: Page): Promise<void> {
    await page
      .getByRole('button', { name: SUBMIT_BUTTON_LABEL_PATTERN })
      .filter({ visible: true })
      .first()
      .click({ timeout: 2_000 })
      .catch(() => undefined);
  }

  private async readLoginStep(session: ActiveLoginSession): Promise<{
    step: LinkedInLoginStep;
    snapshot: LinkedInLoginPageSnapshot | null;
  }> {
    if (!isDefined(session.page) || !isDefined(session.context)) {
      return { step: { kind: 'PENDING' }, snapshot: null };
    }

    try {
      const hasSessionCookies = isDefined(
        await this.extractLinkedInCookies(session.context),
      );
      const snapshot = await captureLinkedInLoginPageSnapshot(
        session.page,
        hasSessionCookies,
      );

      return { step: classifyLinkedInLoginStep(snapshot), snapshot };
    } catch {
      // The execution context is torn down mid-navigation; the next poll sees the new page
      return { step: { kind: 'PENDING' }, snapshot: null };
    }
  }

  private async waitForLoginStep(
    session: ActiveLoginSession,
  ): Promise<LinkedInLoginStep> {
    const startedAt = Date.now();
    const deadline = startedAt + LINKEDIN_LOGIN_STEP_TIMEOUT_MS;
    let consecutiveUnsupportedPolls = 0;
    let hasClickedSubmitButton = false;
    let lastSnapshot: LinkedInLoginPageSnapshot | null = null;

    while (Date.now() < deadline) {
      await wait(LINKEDIN_LOGIN_STEP_POLL_INTERVAL_MS);

      if (!LIVE_SESSION_STATUSES.has(session.status)) {
        return { kind: 'PENDING' };
      }

      const { step, snapshot } = await this.readLoginStep(session);

      lastSnapshot = snapshot ?? lastSnapshot;

      if (step.kind === 'UNSUPPORTED') {
        consecutiveUnsupportedPolls += 1;

        if (
          consecutiveUnsupportedPolls >= UNSUPPORTED_STEP_CONFIRMATION_POLLS
        ) {
          this.logUnresolvedStep(step, snapshot);

          return step;
        }

        continue;
      }

      consecutiveUnsupportedPolls = 0;

      if (step.kind !== 'PENDING') {
        return step;
      }

      if (
        !hasClickedSubmitButton &&
        snapshot?.hasSubmitMarker === true &&
        isDefined(session.page) &&
        Date.now() - startedAt >= SUBMIT_BUTTON_FALLBACK_DELAY_MS
      ) {
        hasClickedSubmitButton = true;
        await this.clickSubmitButtonIfStillPending(session.page);
      }
    }

    // A screen LinkedIn re-rendered in place may still carry the marker, so judge it as it stands
    const finalStep = isDefined(lastSnapshot)
      ? classifyLinkedInLoginStep({ ...lastSnapshot, hasSubmitMarker: false })
      : ({ kind: 'PENDING' } as const);

    if (finalStep.kind === 'PENDING' || finalStep.kind === 'UNSUPPORTED') {
      this.logUnresolvedStep(finalStep, lastSnapshot);
    }

    return finalStep;
  }

  private logUnresolvedStep(
    step: LinkedInLoginStep,
    snapshot: LinkedInLoginPageSnapshot | null,
  ): void {
    if (!isDefined(snapshot)) {
      this.logger.warn(`LinkedIn sign-in stopped at ${step.kind}`);

      return;
    }

    let pathname = snapshot.url;

    try {
      pathname = new URL(snapshot.url).pathname;
    } catch {
      // Keep the raw value when LinkedIn reports an unparsable URL
    }

    this.logger.warn(
      `LinkedIn sign-in stopped at ${step.kind}: ${JSON.stringify({
        pathname,
        hasPasswordInput: snapshot.hasPasswordInput,
        hasCaptcha: snapshot.hasCaptcha,
        hasSubmitMarker: snapshot.hasSubmitMarker,
        errorText: snapshot.errorText,
        ...snapshot.diagnostics,
      })}`,
    );
  }

  private async applyLoginStep(
    session: ActiveLoginSession,
    step: LinkedInLoginStep,
  ): Promise<void> {
    if (!LIVE_SESSION_STATUSES.has(session.status)) {
      return;
    }

    switch (step.kind) {
      case 'AUTHENTICATED':
        return this.saveChannel(session);
      case 'VERIFICATION_CODE': {
        const isRetryOfSameStep =
          session.status ===
          LinkedInLoginSessionStatus.VERIFICATION_CODE_REQUIRED;

        session.status = LinkedInLoginSessionStatus.VERIFICATION_CODE_REQUIRED;
        session.verificationMethod = step.method;
        session.challengeMessage = step.challengeMessage;
        session.errorMessage = isRetryOfSameStep
          ? (step.errorText ??
            msg`That code did not work. Check it and try again.`)
          : null;

        return;
      }
      case 'APP_APPROVAL':
        session.status = LinkedInLoginSessionStatus.APP_APPROVAL_REQUIRED;
        session.verificationMethod = null;
        session.challengeMessage = step.challengeMessage;
        session.errorMessage = null;

        return;
      case 'CAPTCHA':
        return this.showCaptcha(session);
      case 'INVALID_CREDENTIALS':
      case 'UNSUPPORTED':
      case 'PENDING':
        return this.failSession(
          session,
          LOGIN_STEP_FAILURE_MESSAGES[step.kind],
        );
    }
  }

  private async saveChannel(session: ActiveLoginSession): Promise<void> {
    const cookies = isDefined(session.context)
      ? await this.extractLinkedInCookies(session.context)
      : null;

    if (!isDefined(cookies)) {
      return this.failSession(session, LOGIN_STEP_FAILURE_MESSAGES.PENDING);
    }

    const sharedChannelFields = {
      ...session.channelSettings,
      liAt: cookies.liAt,
      jsessionId: cookies.jsessionId,
      extraCookies: cookies.extraCookies,
      userAgent: session.userAgent,
      secChUa: session.secChUa,
      secChUaPlatform: session.secChUaPlatform,
      conversationsQueryId: session.conversationsQueryId,
      messagesQueryId: session.messagesQueryId,
    };

    try {
      session.channel = isDefined(session.existingChannelId)
        ? await this.linkedInChannelMetadataService.updateChannel({
            ...sharedChannelFields,
            id: session.existingChannelId,
            workspaceId: session.workspaceId,
            proxyUrl: session.proxyUrl,
            clearProxy: session.clearProxy,
          })
        : await this.linkedInChannelMetadataService.createChannel({
            ...sharedChannelFields,
            workspaceId: session.workspaceId,
            userWorkspaceId: session.userWorkspaceId,
            proxyUrl: session.proxyUrl,
          });
    } catch (error) {
      await this.failSession(
        session,
        error instanceof LinkedInChannelException &&
          error.code === LinkedInChannelExceptionCode.DUPLICATE_CHANNEL
          ? msg`This LinkedIn account is already connected to this workspace.`
          : msg`Signed in to LinkedIn, but the account could not be saved. Please try again.`,
      );

      throw error;
    }

    session.status = LinkedInLoginSessionStatus.AUTHENTICATED;
    session.verificationMethod = null;
    session.challengeMessage = null;
    session.errorMessage = null;
    await this.closeSessionBrowser(session);
    this.scheduleEviction(session);
  }

  private async failSession(
    session: ActiveLoginSession,
    errorMessage: MessageDescriptor,
  ): Promise<void> {
    session.status = LinkedInLoginSessionStatus.FAILED;
    session.errorMessage = errorMessage;
    await this.closeSessionBrowser(session);
    this.scheduleEviction(session);
  }

  private enforceSessionLimitsOrThrow(workspaceId: string): void {
    const liveSessions = [...this.sessions.values()].filter((session) =>
      LIVE_SESSION_STATUSES.has(session.status),
    );
    const workspaceLiveSessions = liveSessions.filter(
      (session) => session.workspaceId === workspaceId,
    );

    if (
      workspaceLiveSessions.length >=
        LINKEDIN_LOGIN_MAX_SESSIONS_PER_WORKSPACE ||
      liveSessions.length >= LINKEDIN_LOGIN_MAX_GLOBAL_SESSIONS
    ) {
      throw new LinkedInChannelException(
        'Too many concurrent LinkedIn login sessions',
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Another LinkedIn sign-in is already in progress. Please finish or close it before starting a new one.`,
        },
      );
    }
  }

  private getOwnedSessionOrThrow({
    sessionId,
    workspaceId,
    userWorkspaceId,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
  }): ActiveLoginSession {
    const session = this.sessions.get(sessionId);

    if (
      !isDefined(session) ||
      session.workspaceId !== workspaceId ||
      session.userWorkspaceId !== userWorkspaceId
    ) {
      throw new LinkedInChannelException(
        `LinkedIn login session ${sessionId} not found`,
        LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
        {
          userFriendlyMessage: msg`This LinkedIn sign-in expired or was closed. Please sign in again.`,
        },
      );
    }

    return session;
  }

  private async extractLinkedInCookies(context: BrowserContext): Promise<{
    liAt: string;
    jsessionId: string;
    extraCookies: Record<string, string>;
  } | null> {
    const cookies = await context.cookies(['https://www.linkedin.com']);
    const liAt = cookies.find((cookie) => cookie.name === 'li_at')?.value;
    const jsessionId = cookies.find(
      (cookie) => cookie.name === 'JSESSIONID',
    )?.value;

    if (!isNonEmptyString(liAt) || !isNonEmptyString(jsessionId)) {
      return null;
    }

    const companionSet = new Set<string>(LINKEDIN_COMPANION_COOKIE_NAMES);
    const extraCookies: Record<string, string> = {};

    for (const cookie of cookies) {
      if (companionSet.has(cookie.name) && isNonEmptyString(cookie.value)) {
        extraCookies[cookie.name] = cookie.value;
      }
    }

    return { liAt, jsessionId, extraCookies };
  }

  private async expireSession(session: ActiveLoginSession): Promise<void> {
    if (!LIVE_SESSION_STATUSES.has(session.status)) {
      return;
    }

    session.status = LinkedInLoginSessionStatus.EXPIRED;
    session.errorMessage = msg`The LinkedIn sign-in timed out after 5 minutes. Please try again.`;
    await this.closeSessionBrowser(session);
    this.scheduleEviction(session);
  }

  private scheduleEviction(session: ActiveLoginSession): void {
    if (isDefined(session.evictionTimer)) {
      clearTimeout(session.evictionTimer);
    }

    session.evictionTimer = setTimeout(() => {
      this.sessions.delete(session.sessionId);
    }, LINKEDIN_LOGIN_FINISHED_RETENTION_MS);
  }

  private async closeSessionBrowser(
    session: ActiveLoginSession,
  ): Promise<void> {
    if (isDefined(session.expirationTimer)) {
      clearTimeout(session.expirationTimer);
      session.expirationTimer = null;
    }

    const context = session.context;

    session.page = null;
    session.context = null;

    if (isDefined(context)) {
      await context.close().catch(() => undefined);
    }

    this.scheduleBrowserIdleShutdown();
  }

  private toDTO(
    session: ActiveLoginSession,
    locale: LinkedInLoginLocale = SOURCE_LOCALE,
  ): LinkedInLoginSessionDTO {
    const errorMessage = session.errorMessage;

    return {
      sessionId: session.sessionId,
      status: session.status,
      verificationMethod: session.verificationMethod,
      challengeMessage: session.challengeMessage,
      captcha:
        session.status === LinkedInLoginSessionStatus.CAPTCHA_REQUIRED
          ? session.captcha
          : null,
      expiresAt: new Date(session.expiresAtMs).toISOString(),
      errorMessage:
        isDefined(errorMessage) && typeof errorMessage !== 'string'
          ? this.i18nService.getI18nInstance(locale)._(errorMessage)
          : errorMessage,
      channel: session.channel,
    };
  }
}
