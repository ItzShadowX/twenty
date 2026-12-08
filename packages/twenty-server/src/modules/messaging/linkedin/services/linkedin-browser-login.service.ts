import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';

import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import {
  type Browser,
  type BrowserContext,
  type CDPSession,
  chromium,
  type Page,
} from 'playwright-core';
import { ConnectedAccountProvider } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  LINKEDIN_COMPANION_COOKIE_NAMES,
  LINKEDIN_DEFAULT_USER_AGENT,
  LINKEDIN_LOGIN_FINISHED_RETENTION_MS,
  LINKEDIN_LOGIN_MAX_GLOBAL_SESSIONS,
  LINKEDIN_LOGIN_MAX_SESSIONS_PER_WORKSPACE,
  LINKEDIN_LOGIN_SESSION_TTL_MS,
  LINKEDIN_LOGIN_URL,
  LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
  LINKEDIN_LOGIN_VIEWPORT_WIDTH,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { type LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { type LinkedInLoginInput } from 'src/modules/messaging/linkedin/dtos/linkedin-login-input.input';
import { type LinkedInLoginSessionDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-login-session.dto';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import { LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';
import {
  LinkedInLoginInputType,
  LinkedInLoginSessionStatus,
} from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';
import {
  isValidLinkedInQueryId,
  parseAndValidateProxyUrlSync,
  safeDecodeURIComponent,
  validateProxyUrlSsrfOrThrow,
} from 'src/modules/messaging/linkedin/utils/linkedin-proxy-validation.util';

const ALLOWED_BROWSER_LOGIN_HOST_SUFFIXES = [
  'linkedin.com',
  'licdn.com',
  'arkoselabs.com',
  'funcaptcha.com',
  'hcaptcha.com',
  'cloudflare.com',
  'recaptcha.net',
  'gstatic.com',
  'googleapis.com',
  'google.com',
  'googleusercontent.com',
  'apple.com',
  'cdn-apple.com',
  'microsoftonline.com',
  'live.com',
  'msftidentity.com',
  'msauth.net',
  'msftauth.net',
];

const SYSTEM_CHROMIUM_CANDIDATE_PATHS = [
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
];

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
      `Proxy connection failed during LinkedIn browser launch: ${rawMessage}`,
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
        userFriendlyMessage: msg`Timed out loading the LinkedIn login page. Check server network connectivity (or proxy speed) and try again.`,
      },
    );
  }

  return new LinkedInChannelException(
    `Failed to launch remote browser session: ${rawMessage}`,
    LinkedInChannelExceptionCode.API_ERROR,
    {
      userFriendlyMessage: msg`Could not start the LinkedIn browser login session. Ensure Chromium is installed on the server and your proxy (if configured) is reachable.`,
    },
  );
};

export const isAllowedBrowserLoginRequestUrl = (rawUrl: string): boolean => {
  if (
    rawUrl.startsWith('data:') ||
    rawUrl.startsWith('blob:') ||
    rawUrl === 'about:blank'
  ) {
    return true;
  }

  try {
    const parsed = new URL(rawUrl);

    if (parsed.protocol !== 'https:') {
      return false;
    }

    const hostname = parsed.hostname.toLowerCase();

    return ALLOWED_BROWSER_LOGIN_HOST_SUFFIXES.some(
      (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
    );
  } catch {
    return false;
  }
};

type PlaywrightProxyConfig = {
  server: string;
  username?: string;
  password?: string;
};

type ActiveLoginSession = {
  sessionId: string;
  workspaceId: string;
  userWorkspaceId: string;
  existingChannelId?: string;
  displayName?: string;
  proxyUrl?: string;
  clearProxy?: boolean;
  userAgent: string;
  secChUa?: string;
  secChUaPlatform?: string;
  conversationsQueryId?: string;
  messagesQueryId?: string;
  dailySendLimit?: number;
  hourlySendLimit?: number;
  dailyNewConversationLimit?: number;
  isWarmupEnabled?: boolean;
  pollIntervalMinutes?: number;
  activeHoursEnabled?: boolean;
  activeHoursStart?: number;
  activeHoursEnd?: number;
  timezone?: string;
  status: LinkedInLoginSessionStatus;
  currentUrl: string;
  latestFrameBase64: string | null;
  frameSeq: number;
  expiresAtMs: number;
  errorMessage: string | null;
  channel: LinkedInChannelDTO | null;
  browser: Browser | null;
  context: BrowserContext | null;
  page: Page | null;
  cdpSession: CDPSession | null;
  expirationTimer: NodeJS.Timeout | null;
  evictionTimer: NodeJS.Timeout | null;
  completingPromise: Promise<void> | null;
};

const LOGIN_FLOW_PATH_PREFIXES = [
  '/login',
  '/uas/',
  '/checkpoint',
  '/authwall',
  '/signup',
  '/challenge',
  '/m/login',
];

export const parsePlaywrightProxyConfig = (
  proxyUrl: string,
): PlaywrightProxyConfig => {
  const parsed = parseAndValidateProxyUrlSync(proxyUrl);

  const portSuffix = isNonEmptyString(parsed.port) ? `:${parsed.port}` : '';
  const server = `${parsed.protocol}//${parsed.hostname}${portSuffix}`;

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

export const isAuthenticatedLinkedInUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    const hostname = parsed.hostname.toLowerCase();

    if (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com')) {
      return false;
    }

    const pathname = parsed.pathname.toLowerCase();

    return !LOGIN_FLOW_PATH_PREFIXES.some((prefix) =>
      pathname.startsWith(prefix),
    );
  } catch {
    return false;
  }
};

@Injectable()
export class LinkedInBrowserLoginService implements OnModuleDestroy {
  private readonly logger = new Logger(LinkedInBrowserLoginService.name);
  private readonly sessions = new Map<string, ActiveLoginSession>();

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly linkedInChannelMetadataService: LinkedInChannelMetadataService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    const closePromises = [...this.sessions.values()].map((session) => {
      if (isDefined(session.evictionTimer)) {
        clearTimeout(session.evictionTimer);
        session.evictionTimer = null;
      }

      return this.cleanupBrowserResources(session);
    });

    await Promise.allSettled(closePromises);
    this.sessions.clear();
  }

  async startSession({
    workspaceId,
    userWorkspaceId,
    existingChannelId,
    displayName,
    proxyUrl,
    clearProxy,
    userAgent,
    dailySendLimit,
    hourlySendLimit,
    dailyNewConversationLimit,
    isWarmupEnabled,
    pollIntervalMinutes,
    activeHoursEnabled,
    activeHoursStart,
    activeHoursEnd,
    timezone,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    existingChannelId?: string;
    displayName?: string;
    proxyUrl?: string;
    clearProxy?: boolean;
    userAgent?: string;
    dailySendLimit?: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    pollIntervalMinutes?: number;
    activeHoursEnabled?: boolean;
    activeHoursStart?: number;
    activeHoursEnd?: number;
    timezone?: string;
  }): Promise<LinkedInLoginSessionDTO> {
    this.enforceSessionLimitsOrThrow(workspaceId);

    const sessionId = randomUUID();
    const expiresAtMs = Date.now() + LINKEDIN_LOGIN_SESSION_TTL_MS;

    let resolvedProxyUrl =
      clearProxy === true
        ? undefined
        : isNonEmptyString(proxyUrl?.trim())
          ? proxyUrl.trim()
          : undefined;
    let resolvedUserAgent = isNonEmptyString(userAgent?.trim())
      ? userAgent.trim()
      : LINKEDIN_DEFAULT_USER_AGENT;
    const derivedHints = deriveClientHintsFromUserAgent(resolvedUserAgent);

    const session: ActiveLoginSession = {
      sessionId,
      workspaceId,
      userWorkspaceId,
      existingChannelId,
      displayName: isNonEmptyString(displayName?.trim())
        ? displayName.trim()
        : undefined,
      proxyUrl: resolvedProxyUrl,
      clearProxy: clearProxy === true ? true : undefined,
      userAgent: resolvedUserAgent,
      secChUa: derivedHints.secChUa,
      secChUaPlatform: derivedHints.secChUaPlatform,
      dailySendLimit,
      hourlySendLimit,
      dailyNewConversationLimit,
      isWarmupEnabled,
      pollIntervalMinutes,
      activeHoursEnabled,
      activeHoursStart,
      activeHoursEnd,
      timezone,
      status: LinkedInLoginSessionStatus.LAUNCHING,
      currentUrl: LINKEDIN_LOGIN_URL,
      latestFrameBase64: null,
      frameSeq: 0,
      expiresAtMs,
      errorMessage: null,
      channel: null,
      browser: null,
      context: null,
      page: null,
      cdpSession: null,
      expirationTimer: null,
      evictionTimer: null,
      completingPromise: null,
    };

    // Reserve concurrency slot synchronously before any await
    this.sessions.set(sessionId, session);

    try {
      if (isDefined(existingChannelId)) {
        const existingChannel = await this.messageChannelRepository.findOne({
          where: { id: existingChannelId, workspaceId },
          relations: { connectedAccount: true },
        });

        if (
          !isDefined(existingChannel) ||
          !isDefined(existingChannel.connectedAccount) ||
          existingChannel.connectedAccount.provider !==
            ConnectedAccountProvider.LINKEDIN
        ) {
          throw new LinkedInChannelException(
            `LinkedIn channel ${existingChannelId} not found`,
            LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
          );
        }

        const existingOptions = this.credentialsService.buildClientOptions(
          existingChannel.connectedAccount,
        );

        if (
          clearProxy !== true &&
          !isDefined(resolvedProxyUrl) &&
          isDefined(existingOptions.proxyUrl)
        ) {
          resolvedProxyUrl = existingOptions.proxyUrl;
          session.proxyUrl = resolvedProxyUrl;
        }

        if (
          !isNonEmptyString(userAgent?.trim()) &&
          isDefined(existingOptions.userAgent)
        ) {
          resolvedUserAgent = existingOptions.userAgent;
          session.userAgent = resolvedUserAgent;
          const updatedHints =
            deriveClientHintsFromUserAgent(resolvedUserAgent);

          session.secChUa = updatedHints.secChUa;
          session.secChUaPlatform = updatedHints.secChUaPlatform;
        }
      }

      let playwrightProxy: PlaywrightProxyConfig | undefined;

      if (isDefined(resolvedProxyUrl)) {
        await validateProxyUrlSsrfOrThrow(resolvedProxyUrl);
        playwrightProxy = parsePlaywrightProxyConfig(resolvedProxyUrl);
      }

      const executablePath = resolveChromiumExecutablePath();

      const browser = await chromium.launch({
        headless: true,
        ...(isDefined(executablePath) ? { executablePath } : {}),
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-blink-features=AutomationControlled',
        ],
      });

      session.browser = browser;

      if (typeof browser.on === 'function') {
        browser.on('disconnected', () => {
          if (
            session.status === LinkedInLoginSessionStatus.ACTIVE ||
            session.status === LinkedInLoginSessionStatus.LAUNCHING
          ) {
            session.status = LinkedInLoginSessionStatus.FAILED;
            session.errorMessage =
              'Remote browser session disconnected unexpectedly. Please try again.';
            session.browser = null;
            session.context = null;
            session.page = null;
            session.cdpSession = null;
            this.scheduleEviction(session);
          }
        });
      }

      const context = await browser.newContext({
        viewport: {
          width: LINKEDIN_LOGIN_VIEWPORT_WIDTH,
          height: LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
        },
        userAgent: resolvedUserAgent,
        extraHTTPHeaders: {
          ...(isNonEmptyString(session.secChUa)
            ? {
                'sec-ch-ua': session.secChUa,
                'sec-ch-ua-mobile': '?0',
              }
            : {}),
          ...(isNonEmptyString(session.secChUaPlatform)
            ? { 'sec-ch-ua-platform': session.secChUaPlatform }
            : {}),
        },
        locale: 'en-US',
        ...(isDefined(playwrightProxy) ? { proxy: playwrightProxy } : {}),
      });

      session.context = context;

      if (typeof context.route === 'function') {
        await context.route('**/*', (route) => {
          if (isAllowedBrowserLoginRequestUrl(route.request().url())) {
            void route.continue();
          } else {
            void route.abort('blockedbyclient');
          }
        });
      }

      const page = await context.newPage();

      session.page = page;

      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', {
          get: () => undefined,
        });
      });

      const cdpSession = await context.newCDPSession(page);

      session.cdpSession = cdpSession;

      cdpSession.on('Page.screencastFrame', (params) => {
        session.latestFrameBase64 = params.data;
        session.frameSeq += 1;

        void cdpSession
          .send('Page.screencastFrameAck', { sessionId: params.sessionId })
          .catch(() => undefined);
      });

      await cdpSession.send('Page.startScreencast', {
        format: 'jpeg',
        quality: 75,
        maxWidth: LINKEDIN_LOGIN_VIEWPORT_WIDTH,
        maxHeight: LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
        everyNthFrame: 1,
      });

      page.on('framenavigated', (frame) => {
        if (frame === page.mainFrame()) {
          session.currentUrl = frame.url();
          void this.checkAndAutoComplete(session);
        }
      });

      if (typeof page.on === 'function') {
        page.on('request', (request) => {
          const detected = extractLinkedInQueryIdsFromUrl(request.url());

          if (isDefined(detected.conversationsQueryId)) {
            session.conversationsQueryId = detected.conversationsQueryId;
          }

          if (isDefined(detected.messagesQueryId)) {
            session.messagesQueryId = detected.messagesQueryId;
          }
        });
      }

      await page.goto(LINKEDIN_LOGIN_URL, {
        waitUntil: 'domcontentloaded',
        timeout: 25_000,
      });

      session.currentUrl = page.url();
      session.status = LinkedInLoginSessionStatus.ACTIVE;

      await this.captureFallbackFrameIfNeeded(session, 0);

      session.expirationTimer = setTimeout(() => {
        void this.expireSession(session);
      }, LINKEDIN_LOGIN_SESSION_TTL_MS);

      return this.toDTO(session);
    } catch (error) {
      await this.cleanupBrowserResources(session);
      this.sessions.delete(sessionId);

      if (error instanceof LinkedInChannelException) {
        throw error;
      }

      const rawMessage =
        error instanceof Error
          ? error.message
          : 'Failed to launch remote browser session';

      this.logger.warn(`LinkedIn browser login launch failed: ${rawMessage}`);

      throw classifyBrowserLaunchError(rawMessage, isDefined(resolvedProxyUrl));
    }
  }

  async getSessionState({
    sessionId,
    workspaceId,
    userWorkspaceId,
    lastFrameSeq,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
    lastFrameSeq?: number;
  }): Promise<LinkedInLoginSessionDTO> {
    const session = this.getOwnedSessionOrThrow({
      sessionId,
      workspaceId,
      userWorkspaceId,
    });

    if (
      session.status === LinkedInLoginSessionStatus.ACTIVE &&
      isDefined(session.page)
    ) {
      session.currentUrl = session.page.url();
      await this.checkAndAutoComplete(session);
    }

    return this.toDTO(session, lastFrameSeq);
  }

  async sendInput({
    workspaceId,
    userWorkspaceId,
    input,
  }: {
    workspaceId: string;
    userWorkspaceId: string;
    input: LinkedInLoginInput;
  }): Promise<LinkedInLoginSessionDTO> {
    const session = this.getOwnedSessionOrThrow({
      sessionId: input.sessionId,
      workspaceId,
      userWorkspaceId,
    });

    if (
      session.status !== LinkedInLoginSessionStatus.ACTIVE ||
      !isDefined(session.page)
    ) {
      return this.toDTO(session);
    }

    const page = session.page;
    const prevFrameSeq = session.frameSeq;

    try {
      switch (input.type) {
        case LinkedInLoginInputType.CLICK: {
          if (isDefined(input.x) && isDefined(input.y)) {
            const clampedX = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_WIDTH, input.x),
            );
            const clampedY = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_HEIGHT, input.y),
            );

            await page.mouse.click(clampedX, clampedY);
          }
          break;
        }
        case LinkedInLoginInputType.MOUSE_DOWN: {
          if (isDefined(input.x) && isDefined(input.y)) {
            const clampedX = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_WIDTH, input.x),
            );
            const clampedY = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_HEIGHT, input.y),
            );

            await page.mouse.move(clampedX, clampedY);
            await page.mouse.down();
          }
          break;
        }
        case LinkedInLoginInputType.MOUSE_MOVE: {
          if (isDefined(input.x) && isDefined(input.y)) {
            const clampedX = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_WIDTH, input.x),
            );
            const clampedY = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_HEIGHT, input.y),
            );

            await page.mouse.move(clampedX, clampedY);
          }
          break;
        }
        case LinkedInLoginInputType.MOUSE_UP: {
          if (isDefined(input.x) && isDefined(input.y)) {
            const clampedX = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_WIDTH, input.x),
            );
            const clampedY = Math.max(
              0,
              Math.min(LINKEDIN_LOGIN_VIEWPORT_HEIGHT, input.y),
            );

            await page.mouse.move(clampedX, clampedY);
          }
          await page.mouse.up();
          break;
        }
        case LinkedInLoginInputType.WHEEL: {
          await page.mouse.wheel(input.deltaX ?? 0, input.deltaY ?? 0);
          break;
        }
        case LinkedInLoginInputType.TYPE: {
          if (isNonEmptyString(input.text)) {
            await page.keyboard.insertText(input.text);
          }
          break;
        }
        case LinkedInLoginInputType.KEY_PRESS: {
          if (isNonEmptyString(input.key)) {
            await page.keyboard.press(input.key);
          }
          break;
        }
        case LinkedInLoginInputType.RELOAD: {
          await page.reload({
            waitUntil: 'domcontentloaded',
            timeout: 20_000,
          });
          break;
        }
        case LinkedInLoginInputType.GO_BACK: {
          await page
            .goBack({ waitUntil: 'domcontentloaded', timeout: 15_000 })
            .catch(() => undefined);
          break;
        }
      }

      session.currentUrl = page.url();
      await this.captureFallbackFrameIfNeeded(session, prevFrameSeq);
      await this.checkAndAutoComplete(session);
    } catch (error) {
      this.logger.debug(
        `LinkedIn login input (${input.type}) failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    return this.toDTO(session);
  }

  async completeSession({
    sessionId,
    workspaceId,
    userWorkspaceId,
  }: {
    sessionId: string;
    workspaceId: string;
    userWorkspaceId: string;
  }): Promise<LinkedInLoginSessionDTO> {
    const session = this.getOwnedSessionOrThrow({
      sessionId,
      workspaceId,
      userWorkspaceId,
    });

    if (session.status === LinkedInLoginSessionStatus.AUTHENTICATED) {
      return this.toDTO(session);
    }

    if (
      session.status !== LinkedInLoginSessionStatus.ACTIVE ||
      !isDefined(session.context)
    ) {
      throw new LinkedInChannelException(
        'LinkedIn login session is no longer active',
        LinkedInChannelExceptionCode.INVALID_INPUT,
        {
          userFriendlyMessage: msg`This login session is no longer active. Please start a new login session.`,
        },
      );
    }

    await this.finalizeWithCookies(session, true);

    return this.toDTO(session);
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
    await this.cleanupBrowserResources(session);
    this.sessions.delete(sessionId);

    return true;
  }

  private enforceSessionLimitsOrThrow(workspaceId: string): void {
    const liveStatuses = new Set<LinkedInLoginSessionStatus>([
      LinkedInLoginSessionStatus.LAUNCHING,
      LinkedInLoginSessionStatus.ACTIVE,
      LinkedInLoginSessionStatus.VERIFYING,
    ]);

    const liveSessions = [...this.sessions.values()].filter((session) =>
      liveStatuses.has(session.status),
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
        'Too many concurrent LinkedIn browser login sessions',
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Another LinkedIn login session is already open. Please finish or close it before starting a new one.`,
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
          userFriendlyMessage: msg`Login session expired or was closed. Please start a new login session.`,
        },
      );
    }

    return session;
  }

  private async checkAndAutoComplete(
    session: ActiveLoginSession,
  ): Promise<void> {
    if (
      session.status !== LinkedInLoginSessionStatus.ACTIVE ||
      isDefined(session.completingPromise) ||
      !isDefined(session.context) ||
      !isAuthenticatedLinkedInUrl(session.currentUrl)
    ) {
      return;
    }

    const cookies = await this.extractLinkedInCookies(session.context);

    if (!isDefined(cookies)) {
      return;
    }

    await this.finalizeWithCookies(session, false);
  }

  private async finalizeWithCookies(
    session: ActiveLoginSession,
    throwIfMissingCookies: boolean,
  ): Promise<void> {
    if (isDefined(session.completingPromise)) {
      await session.completingPromise;

      return;
    }

    const run = async () => {
      if (!isDefined(session.context)) {
        return;
      }

      const cookies = await this.extractLinkedInCookies(session.context);

      if (!isDefined(cookies)) {
        if (throwIfMissingCookies) {
          throw new LinkedInChannelException(
            'LinkedIn session cookies not found yet',
            LinkedInChannelExceptionCode.INVALID_COOKIES,
            {
              userFriendlyMessage: msg`LinkedIn sign-in is not finished yet. Please complete login and any 2FA verification in the browser window first.`,
            },
          );
        }

        return;
      }

      session.status = LinkedInLoginSessionStatus.VERIFYING;

      if (isDefined(session.expirationTimer)) {
        clearTimeout(session.expirationTimer);
        session.expirationTimer = null;
      }

      try {
        const channel = isDefined(session.existingChannelId)
          ? await this.linkedInChannelMetadataService.updateChannel({
              id: session.existingChannelId,
              workspaceId: session.workspaceId,
              liAt: cookies.liAt,
              jsessionId: cookies.jsessionId,
              extraCookies: cookies.extraCookies,
              userAgent: session.userAgent,
              ...(isDefined(session.secChUa)
                ? { secChUa: session.secChUa }
                : {}),
              ...(isDefined(session.secChUaPlatform)
                ? { secChUaPlatform: session.secChUaPlatform }
                : {}),
              ...(isDefined(session.conversationsQueryId)
                ? { conversationsQueryId: session.conversationsQueryId }
                : {}),
              ...(isDefined(session.messagesQueryId)
                ? { messagesQueryId: session.messagesQueryId }
                : {}),
              ...(session.clearProxy === true
                ? { clearProxy: true }
                : isDefined(session.proxyUrl)
                  ? { proxyUrl: session.proxyUrl }
                  : {}),
              ...(isDefined(session.dailySendLimit)
                ? { dailySendLimit: session.dailySendLimit }
                : {}),
              ...(isDefined(session.hourlySendLimit)
                ? { hourlySendLimit: session.hourlySendLimit }
                : {}),
              ...(isDefined(session.dailyNewConversationLimit)
                ? {
                    dailyNewConversationLimit:
                      session.dailyNewConversationLimit,
                  }
                : {}),
              ...(isDefined(session.isWarmupEnabled)
                ? { isWarmupEnabled: session.isWarmupEnabled }
                : {}),
              ...(isDefined(session.pollIntervalMinutes)
                ? { pollIntervalMinutes: session.pollIntervalMinutes }
                : {}),
              ...(isDefined(session.activeHoursEnabled)
                ? { activeHoursEnabled: session.activeHoursEnabled }
                : {}),
              ...(isDefined(session.activeHoursStart)
                ? { activeHoursStart: session.activeHoursStart }
                : {}),
              ...(isDefined(session.activeHoursEnd)
                ? { activeHoursEnd: session.activeHoursEnd }
                : {}),
              ...(isDefined(session.timezone)
                ? { timezone: session.timezone }
                : {}),
            })
          : await this.linkedInChannelMetadataService.createChannel({
              workspaceId: session.workspaceId,
              userWorkspaceId: session.userWorkspaceId,
              liAt: cookies.liAt,
              jsessionId: cookies.jsessionId,
              extraCookies: cookies.extraCookies,
              displayName: session.displayName,
              proxyUrl: session.proxyUrl,
              userAgent: session.userAgent,
              secChUa: session.secChUa,
              secChUaPlatform: session.secChUaPlatform,
              conversationsQueryId: session.conversationsQueryId,
              messagesQueryId: session.messagesQueryId,
              dailySendLimit: session.dailySendLimit,
              hourlySendLimit: session.hourlySendLimit,
              dailyNewConversationLimit: session.dailyNewConversationLimit,
              isWarmupEnabled: session.isWarmupEnabled,
              pollIntervalMinutes: session.pollIntervalMinutes,
              activeHoursEnabled: session.activeHoursEnabled,
              activeHoursStart: session.activeHoursStart,
              activeHoursEnd: session.activeHoursEnd,
              timezone: session.timezone,
            });

        session.channel = channel;
        session.status = LinkedInLoginSessionStatus.AUTHENTICATED;
        session.errorMessage = null;
        await this.cleanupBrowserResources(session);
        this.scheduleEviction(session);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Failed to save LinkedIn session';

        if (
          error instanceof LinkedInChannelException &&
          error.code === LinkedInChannelExceptionCode.DUPLICATE_CHANNEL
        ) {
          session.status = LinkedInLoginSessionStatus.FAILED;
          session.errorMessage =
            'This LinkedIn account is already connected to this workspace.';
          await this.cleanupBrowserResources(session);
          this.scheduleEviction(session);

          if (throwIfMissingCookies) {
            throw error;
          }

          return;
        }

        // Never resurrect an already-terminated session
        const currentStatus = session.status as LinkedInLoginSessionStatus;

        if (
          currentStatus === LinkedInLoginSessionStatus.EXPIRED ||
          currentStatus === LinkedInLoginSessionStatus.CANCELLED ||
          currentStatus === LinkedInLoginSessionStatus.FAILED
        ) {
          if (throwIfMissingCookies) {
            throw error;
          }

          return;
        }

        // Cookies may not be fully settled yet during a redirect chain; keep session open so user can finish
        session.status = LinkedInLoginSessionStatus.ACTIVE;
        session.errorMessage = message;

        const remainingMs = Math.max(10_000, session.expiresAtMs - Date.now());

        session.expirationTimer = setTimeout(() => {
          void this.expireSession(session);
        }, remainingMs);

        if (throwIfMissingCookies) {
          throw error;
        }
      }
    };

    session.completingPromise = run().finally(() => {
      session.completingPromise = null;
    });

    await session.completingPromise;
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

  private async captureFallbackFrameIfNeeded(
    session: ActiveLoginSession,
    previousFrameSeq: number,
  ): Promise<void> {
    if (!isDefined(session.page)) {
      return;
    }

    // Give CDP screencast a brief window to deliver a fresh frame before falling back to screenshot()
    await new Promise((resolve) => setTimeout(resolve, 80));

    if (
      session.frameSeq > previousFrameSeq &&
      isDefined(session.latestFrameBase64)
    ) {
      return;
    }

    try {
      const buffer = await session.page.screenshot({
        type: 'jpeg',
        quality: 75,
      });

      session.latestFrameBase64 = buffer.toString('base64');
      session.frameSeq += 1;
    } catch {
      // Page may be mid-navigation; CDP screencast will deliver the next painted frame
    }
  }

  private async expireSession(session: ActiveLoginSession): Promise<void> {
    if (
      session.status === LinkedInLoginSessionStatus.VERIFYING ||
      session.status === LinkedInLoginSessionStatus.AUTHENTICATED ||
      session.status === LinkedInLoginSessionStatus.CANCELLED ||
      session.status === LinkedInLoginSessionStatus.FAILED
    ) {
      return;
    }

    session.status = LinkedInLoginSessionStatus.EXPIRED;
    session.errorMessage =
      'Login session timed out after 5 minutes. Please try again.';
    await this.cleanupBrowserResources(session);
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

  private async cleanupBrowserResources(
    session: ActiveLoginSession,
  ): Promise<void> {
    if (isDefined(session.expirationTimer)) {
      clearTimeout(session.expirationTimer);
      session.expirationTimer = null;
    }

    const cdpSession = session.cdpSession;
    const context = session.context;
    const browser = session.browser;

    session.cdpSession = null;
    session.page = null;
    session.context = null;
    session.browser = null;

    if (isDefined(cdpSession)) {
      await cdpSession.send('Page.stopScreencast').catch(() => undefined);
      await cdpSession.detach().catch(() => undefined);
    }

    if (isDefined(context)) {
      await context.close().catch(() => undefined);
    }

    if (isDefined(browser)) {
      await browser.close().catch(() => undefined);
    }
  }

  private toDTO(
    session: ActiveLoginSession,
    lastFrameSeq?: number,
  ): LinkedInLoginSessionDTO {
    const shouldOmitFrame =
      isDefined(lastFrameSeq) && lastFrameSeq === session.frameSeq;

    return {
      sessionId: session.sessionId,
      status: session.status,
      currentUrl: session.currentUrl,
      screenshotBase64: shouldOmitFrame ? null : session.latestFrameBase64,
      frameSeq: session.frameSeq,
      viewportWidth: LINKEDIN_LOGIN_VIEWPORT_WIDTH,
      viewportHeight: LINKEDIN_LOGIN_VIEWPORT_HEIGHT,
      expiresAt: new Date(session.expiresAtMs).toISOString(),
      errorMessage: session.errorMessage,
      channel: session.channel,
    };
  }
}
