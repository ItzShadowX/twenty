import { chromium } from 'playwright-core';
import { type Repository } from 'typeorm';

import { type I18nService } from 'src/engine/core-modules/i18n/i18n.service';
import { type MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { type LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import {
  buildChromiumEnvironment,
  classifyBrowserLaunchError,
  deriveClientHintsFromUserAgent,
  extractLinkedInQueryIdsFromUrl,
  isAllowedLoginRequestUrl,
  isChromiumSandboxUnavailableError,
  LinkedInBrowserLoginService,
  parsePlaywrightProxyConfig,
  resolveChromiumExecutablePath,
} from 'src/modules/messaging/linkedin/services/linkedin-browser-login.service';
import { type LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import { type LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';
import {
  LinkedInLoginSessionStatus,
  LinkedInLoginVerificationMethod,
} from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';
import {
  captureLinkedInLoginCaptcha,
  captureLinkedInLoginPageSnapshot,
  type LinkedInLoginPageSnapshot,
} from 'src/modules/messaging/linkedin/utils/linkedin-login-step.util';

jest.mock('playwright-core', () => ({
  chromium: {
    launch: jest.fn(),
    connect: jest.fn(),
  },
}));

jest.mock(
  'src/modules/messaging/linkedin/constants/linkedin-channel.constants',
  () => ({
    ...jest.requireActual(
      'src/modules/messaging/linkedin/constants/linkedin-channel.constants',
    ),
    LINKEDIN_LOGIN_STEP_POLL_INTERVAL_MS: 1,
    LINKEDIN_LOGIN_STEP_TIMEOUT_MS: 200,
  }),
);

jest.mock(
  'src/modules/messaging/linkedin/utils/linkedin-login-step.util',
  () => ({
    ...jest.requireActual(
      'src/modules/messaging/linkedin/utils/linkedin-login-step.util',
    ),
    captureLinkedInLoginPageSnapshot: jest.fn(),
    captureLinkedInLoginCaptcha: jest.fn(),
  }),
);

describe('LinkedInBrowserLoginService', () => {
  describe('extractLinkedInQueryIdsFromUrl', () => {
    it('extracts conversations and messages GraphQL queryIds from Voyager URLs', () => {
      expect(
        extractLinkedInQueryIdsFromUrl(
          'https://www.linkedin.com/voyager/api/voyagerMessagingGraphQL/graphql?queryId=messengerConversations.abc123&variables=()',
        ),
      ).toEqual({ conversationsQueryId: 'messengerConversations.abc123' });

      expect(
        extractLinkedInQueryIdsFromUrl(
          'https://www.linkedin.com/voyager/api/voyagerMessagingGraphQL/graphql?queryId=messengerMessages.def456&variables=()',
        ),
      ).toEqual({ messagesQueryId: 'messengerMessages.def456' });

      expect(
        extractLinkedInQueryIdsFromUrl('https://www.linkedin.com/feed/'),
      ).toEqual({});

      expect(
        extractLinkedInQueryIdsFromUrl(
          'https://evil.example.com/voyagerMessagingGraphQL/graphql?queryId=messengerConversations.abc123',
        ),
      ).toEqual({});
    });
  });

  describe('isAllowedLoginRequestUrl', () => {
    it('allows LinkedIn and captcha providers over HTTPS and blocks everything else', () => {
      expect(isAllowedLoginRequestUrl('https://www.linkedin.com/login')).toBe(
        true,
      );
      expect(isAllowedLoginRequestUrl('https://static.licdn.com/app.js')).toBe(
        true,
      );
      expect(
        isAllowedLoginRequestUrl(
          'https://www.google.com/recaptcha/enterprise/anchor?k=abc',
        ),
      ).toBe(true);
      expect(isAllowedLoginRequestUrl('http://www.linkedin.com/login')).toBe(
        false,
      );
      expect(isAllowedLoginRequestUrl('http://127.0.0.1:3000/graphql')).toBe(
        false,
      );
      expect(
        isAllowedLoginRequestUrl('https://linkedin.com.attacker.example/'),
      ).toBe(false);
    });
  });

  describe('resolveChromiumExecutablePath', () => {
    it('prefers existing PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH and falls back cleanly when missing', () => {
      expect(
        resolveChromiumExecutablePath(
          { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/custom/chrome' },
          (path) => path === '/custom/chrome',
        ),
      ).toBe('/custom/chrome');

      expect(
        resolveChromiumExecutablePath(
          { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/stale/chrome' },
          (path) => path === '/usr/bin/chromium',
          () => '/missing/playwright/chrome',
        ),
      ).toBe('/usr/bin/chromium');

      expect(
        resolveChromiumExecutablePath(
          { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: '/custom/chrome' },
          () => false,
        ),
      ).toBe('/custom/chrome');

      expect(
        resolveChromiumExecutablePath(
          {},
          (path) => path === '/usr/bin/chromium-browser',
          () => '/missing/playwright/chrome',
        ),
      ).toBe('/usr/bin/chromium-browser');

      expect(
        resolveChromiumExecutablePath(
          {},
          (path) => path === '/playwright/chrome',
          () => '/playwright/chrome',
        ),
      ).toBeUndefined();
    });
  });

  describe('deriveClientHintsFromUserAgent', () => {
    it('derives matching Chrome brand and platform hints without HeadlessChrome', () => {
      const hints = deriveClientHintsFromUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
      );

      expect(hints.secChUa).toContain('"Google Chrome";v="135"');
      expect(hints.secChUa).not.toContain('Headless');
      expect(hints.secChUaPlatform).toBe('"Windows"');
    });
  });

  describe('classifyBrowserLaunchError', () => {
    it('classifies missing Chromium vs proxy connection errors separately', () => {
      const missingChromium = classifyBrowserLaunchError(
        "browserType.launch: Executable doesn't exist at /ms-playwright/chromium",
        false,
      );

      expect(missingChromium.code).toBe(LinkedInChannelExceptionCode.API_ERROR);
      expect(missingChromium.message).toContain(
        'Chromium binary is unavailable',
      );

      const proxyFailure = classifyBrowserLaunchError(
        'page.goto: net::ERR_PROXY_CONNECTION_FAILED at https://www.linkedin.com/login',
        true,
      );

      expect(proxyFailure.code).toBe(LinkedInChannelExceptionCode.PROXY_ERROR);
    });
  });

  describe('Chromium launch hardening', () => {
    it('passes only non-secret variables to the browser', () => {
      expect(
        buildChromiumEnvironment({
          PATH: '/usr/bin',
          HOME: '/home/app',
          PG_DATABASE_URL: 'postgres://secret',
          APP_SECRET: 'secret',
        }),
      ).toEqual({ PATH: '/usr/bin', HOME: '/home/app' });
    });

    it('recognizes a missing sandbox but not other launch failures', () => {
      expect(
        isChromiumSandboxUnavailableError(
          new Error('No usable sandbox! Update your kernel'),
        ),
      ).toBe(true);
      expect(
        isChromiumSandboxUnavailableError(
          new Error("Executable doesn't exist at /ms-playwright/chromium"),
        ),
      ).toBe(false);
    });
  });

  describe('parsePlaywrightProxyConfig', () => {
    it('separates credentials from proxy server URL', () => {
      expect(
        parsePlaywrightProxyConfig('http://myUser:my%40Pass@proxy.test:8080'),
      ).toEqual({
        server: 'http://proxy.test:8080',
        username: 'myUser',
        password: 'my@Pass',
      });
    });

    it('pins plain-HTTP proxies to the validated address but keeps HTTPS hostnames', () => {
      expect(
        parsePlaywrightProxyConfig('http://proxy.test:8080', '203.0.113.7')
          .server,
      ).toBe('http://203.0.113.7:8080');
      expect(
        parsePlaywrightProxyConfig('http://proxy.test:8080', '2001:db8::7')
          .server,
      ).toBe('http://[2001:db8::7]:8080');
      expect(
        parsePlaywrightProxyConfig('https://proxy.test:8443', '203.0.113.7')
          .server,
      ).toBe('https://proxy.test:8443');
    });

    it('rejects unsupported proxy protocols and internal IP addresses', () => {
      expect(() =>
        parsePlaywrightProxyConfig('socks5://proxy.test:1080'),
      ).toThrow('Only http:// and https:// proxy URLs are supported');

      expect(() => parsePlaywrightProxyConfig('http://127.0.0.1:8080')).toThrow(
        /restricted internal/,
      );
    });
  });

  describe('sign-in flow', () => {
    const SESSION_COOKIES = [
      { name: 'li_at', value: 'cookie-li-at' },
      { name: 'JSESSIONID', value: '"ajax:12345"' },
      { name: 'bcookie', value: 'b-cookie' },
    ];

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
        heading: null,
        visibleInputs: [],
        buttonLabels: [],
        frameUrls: [],
        textSample: '',
      },
    };

    const EMAIL_PIN_PAGE: LinkedInLoginPageSnapshot = {
      ...LOGIN_PAGE,
      url: 'https://www.linkedin.com/checkpoint/challenge/abc',
      hasPasswordInput: false,
      pinInputDescriptor: 'input__email_verification_pin pin',
      challengeText: 'Enter the code we sent to a***@example.com',
      pageText: "Let's do a quick verification",
    };

    const FEED_PAGE: LinkedInLoginPageSnapshot = {
      ...LOGIN_PAGE,
      url: 'https://www.linkedin.com/feed/',
      hasPasswordInput: false,
      pageText: 'Home',
    };

    const CAPTCHA_PAGE: LinkedInLoginPageSnapshot = {
      ...LOGIN_PAGE,
      url: 'https://www.linkedin.com/login/',
      hasPasswordInput: false,
      hasCaptcha: true,
      pageText: 'Quick security check',
    };

    const BLANK_TRANSITION_PAGE: LinkedInLoginPageSnapshot = {
      ...LOGIN_PAGE,
      url: 'https://www.linkedin.com/login/',
      hasPasswordInput: false,
      pageText: '',
    };

    const CAPTCHA_CAPTURE = {
      image: 'data:image/jpeg;base64,AAAA',
      left: 480,
      top: 406,
      width: 320,
      height: 95,
    };

    let service: LinkedInBrowserLoginService;
    let createChannelMock: jest.Mock;
    let contextCookiesMock: jest.Mock;
    let contextCloseMock: jest.Mock;
    let pressSequentiallyMock: jest.Mock;
    let mouseClickMock: jest.Mock;
    let currentPage: LinkedInLoginPageSnapshot;

    const startSession = (overrides: Record<string, unknown> = {}) =>
      service.startSession({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        emailOrPhone: 'founder@example.com',
        password: 'secret-password',
        ...overrides,
      });

    beforeEach(() => {
      jest.useRealTimers();
      jest.clearAllMocks();
      currentPage = LOGIN_PAGE;
      contextCookiesMock = jest.fn().mockResolvedValue([]);
      contextCloseMock = jest.fn().mockResolvedValue(undefined);
      pressSequentiallyMock = jest.fn().mockResolvedValue(undefined);
      mouseClickMock = jest.fn().mockResolvedValue(undefined);
      (captureLinkedInLoginCaptcha as jest.Mock).mockResolvedValue(
        CAPTCHA_CAPTURE,
      );

      (captureLinkedInLoginPageSnapshot as jest.Mock).mockImplementation(
        async (_page: unknown, hasSessionCookies: boolean) => ({
          ...currentPage,
          hasSessionCookies,
        }),
      );

      const mockLocator: Record<string, jest.Mock> = {
        first: jest.fn(() => mockLocator),
        filter: jest.fn(() => mockLocator),
        waitFor: jest.fn().mockResolvedValue(undefined),
        fill: jest.fn().mockResolvedValue(undefined),
        pressSequentially: pressSequentiallyMock,
        press: jest.fn().mockResolvedValue(undefined),
        evaluate: jest.fn().mockResolvedValue(undefined),
        click: jest.fn().mockResolvedValue(undefined),
        count: jest.fn().mockResolvedValue(1),
      };

      const mockFrame = { locator: jest.fn(() => mockLocator) };

      const mockPage = {
        frames: jest.fn(() => [mockFrame]),
        mainFrame: jest.fn(() => mockFrame),
        addInitScript: jest.fn().mockResolvedValue(undefined),
        on: jest.fn(),
        goto: jest.fn().mockResolvedValue(undefined),
        url: jest.fn(() => currentPage.url),
        waitForSelector: jest.fn().mockResolvedValue(undefined),
        evaluate: jest.fn().mockResolvedValue(undefined),
        locator: jest.fn(() => mockLocator),
        getByRole: jest.fn(() => mockLocator),
        mouse: {
          move: jest.fn().mockResolvedValue(undefined),
          click: mouseClickMock,
        },
      };

      const mockBrowser = {
        on: jest.fn(),
        newContext: jest.fn().mockImplementation(async () => ({
          route: jest.fn().mockResolvedValue(undefined),
          newPage: jest.fn().mockResolvedValue(mockPage),
          cookies: contextCookiesMock,
          close: contextCloseMock,
        })),
        close: jest.fn().mockResolvedValue(undefined),
      };

      (chromium.launch as jest.Mock).mockResolvedValue(mockBrowser);
      (chromium.connect as jest.Mock).mockResolvedValue(mockBrowser);

      createChannelMock = jest.fn().mockResolvedValue({
        id: 'channel-1',
        handle: 'https://www.linkedin.com/in/test-user',
      } as LinkedInChannelDTO);

      service = new LinkedInBrowserLoginService(
        { findOne: jest.fn() } as unknown as Repository<MessageChannelEntity>,
        {
          buildClientOptions: jest.fn(),
        } as unknown as LinkedInChannelCredentialsService,
        {
          createChannel: createChannelMock,
          updateChannel: jest.fn(),
        } as unknown as LinkedInChannelMetadataService,
        {
          getI18nInstance: () => ({
            _: (descriptor: { message?: string }) => descriptor.message,
          }),
        } as unknown as I18nService,
      );
    });

    afterEach(async () => {
      await service.onModuleDestroy();
      jest.useFakeTimers();
    });

    it('signs in with credentials and saves the channel when no challenge is shown', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = FEED_PAGE;
          contextCookiesMock.mockResolvedValue(SESSION_COOKIES);
        }
      });

      const result = await startSession({
        displayName: 'Founder',
        dailySendLimit: 20,
      });

      expect(result.status).toBe(LinkedInLoginSessionStatus.AUTHENTICATED);
      expect(result.channel?.id).toBe('channel-1');
      expect(createChannelMock).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceId: 'ws-1',
          userWorkspaceId: 'uw-1',
          liAt: 'cookie-li-at',
          jsessionId: '"ajax:12345"',
          extraCookies: { bcookie: 'b-cookie' },
          displayName: 'Founder',
          dailySendLimit: 20,
        }),
      );
      expect(contextCloseMock).toHaveBeenCalledTimes(1);
    });

    it('asks for an email code, reports a wrong code, then saves the channel', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = EMAIL_PIN_PAGE;
        }
      });

      const challenged = await startSession();

      expect(challenged).toMatchObject({
        status: LinkedInLoginSessionStatus.VERIFICATION_CODE_REQUIRED,
        verificationMethod: LinkedInLoginVerificationMethod.EMAIL,
        challengeMessage: 'Enter the code we sent to a***@example.com',
        errorMessage: null,
      });

      const wrongCode = await service.submitVerificationCode({
        sessionId: challenged.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        code: '000000',
      });

      expect(wrongCode.status).toBe(
        LinkedInLoginSessionStatus.VERIFICATION_CODE_REQUIRED,
      );
      expect(wrongCode.errorMessage).toBe(
        'That code did not work. Check it and try again.',
      );
      expect(createChannelMock).not.toHaveBeenCalled();

      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === '123456') {
          currentPage = FEED_PAGE;
          contextCookiesMock.mockResolvedValue(SESSION_COOKIES);
        }
      });

      const verified = await service.submitVerificationCode({
        sessionId: challenged.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        code: '123456',
      });

      expect(verified.status).toBe(LinkedInLoginSessionStatus.AUTHENTICATED);
      expect(createChannelMock).toHaveBeenCalledTimes(1);
    });

    it('fails with a clear message when LinkedIn rejects the password', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = {
            ...LOGIN_PAGE,
            errorText: 'Wrong email or password. Try again.',
          };
        }
      });

      const result = await startSession();

      expect(result.status).toBe(LinkedInLoginSessionStatus.FAILED);
      expect(result.errorMessage).toBe(
        'LinkedIn did not accept that email or password. Check them and try again.',
      );
      expect(contextCloseMock).toHaveBeenCalledTimes(1);
      expect(createChannelMock).not.toHaveBeenCalled();
    });

    it('fails with a proxy hint when LinkedIn never reacts to the submitted form', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = { ...LOGIN_PAGE, hasSubmitMarker: true };
        }
      });

      const result = await startSession();

      expect(result.status).toBe(LinkedInLoginSessionStatus.FAILED);
      expect(result.errorMessage).toBe(
        'LinkedIn did not respond to the sign-in. Test your proxy, wait a minute, and try again.',
      );
      expect(contextCloseMock).toHaveBeenCalledTimes(1);
    });

    it('keeps the typed password out of errors when typing fails', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          throw new Error(
            'locator.pressSequentially: Target closed\nCall log:\n  - type "secret-password"',
          );
        }
      });

      const failure = await startSession().catch((error: Error) => error);

      expect(failure).toBeInstanceOf(Error);
      expect((failure as Error).message).not.toContain('secret-password');
    });

    it('waits for app approval and saves the channel once LinkedIn confirms it', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = {
            ...LOGIN_PAGE,
            url: 'https://www.linkedin.com/checkpoint/challenge/xyz',
            hasPasswordInput: false,
            challengeText: 'Open your LinkedIn app and tap Yes to confirm.',
            pageText: 'Check your LinkedIn app. We sent a notification.',
          };
        }
      });

      const pending = await startSession();

      expect(pending.status).toBe(
        LinkedInLoginSessionStatus.APP_APPROVAL_REQUIRED,
      );

      const stillPending = await service.getSessionState({
        sessionId: pending.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      expect(stillPending.status).toBe(
        LinkedInLoginSessionStatus.APP_APPROVAL_REQUIRED,
      );

      currentPage = {
        ...LOGIN_PAGE,
        url: 'https://www.linkedin.com/checkpoint/redirect',
        hasPasswordInput: false,
        pageText: 'One moment',
        diagnostics: { ...LOGIN_PAGE.diagnostics, heading: 'One moment' },
      };

      const redirectHop = await service.getSessionState({
        sessionId: pending.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      expect(redirectHop.status).toBe(
        LinkedInLoginSessionStatus.APP_APPROVAL_REQUIRED,
      );

      currentPage = FEED_PAGE;
      contextCookiesMock.mockResolvedValue(SESSION_COOKIES);

      const approved = await service.getSessionState({
        sessionId: pending.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      expect(approved.status).toBe(LinkedInLoginSessionStatus.AUTHENTICATED);
      expect(createChannelMock).toHaveBeenCalledTimes(1);
    });

    it('shows the security check, forwards clicks, then finishes the sign-in', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = CAPTCHA_PAGE;
        }
      });
      mouseClickMock.mockImplementation(async () => {
        currentPage = BLANK_TRANSITION_PAGE;
      });

      const owner = { workspaceId: 'ws-1', userWorkspaceId: 'uw-1' };
      const challenge = await startSession();

      expect(challenge.status).toBe(
        LinkedInLoginSessionStatus.CAPTCHA_REQUIRED,
      );
      expect(challenge.captcha).toEqual(CAPTCHA_CAPTURE);

      const outsideClick = await service.clickCaptcha({
        ...owner,
        sessionId: challenge.sessionId,
        x: 20,
        y: 20,
      });

      expect(outsideClick.status).toBe(
        LinkedInLoginSessionStatus.CAPTCHA_REQUIRED,
      );
      expect(mouseClickMock).not.toHaveBeenCalled();

      const afterClick = await service.clickCaptcha({
        ...owner,
        sessionId: challenge.sessionId,
        x: 515,
        y: 453,
      });

      expect(mouseClickMock).toHaveBeenCalledWith(515, 453, { delay: 60 });
      expect(afterClick.status).toBe(LinkedInLoginSessionStatus.SIGNING_IN);
      expect(afterClick.captcha).toBeNull();

      currentPage = FEED_PAGE;
      contextCookiesMock.mockResolvedValue(SESSION_COOKIES);

      let state = afterClick;

      for (
        let poll = 0;
        poll < 50 && state.status !== 'AUTHENTICATED';
        poll++
      ) {
        await new Promise((resolve) => setTimeout(resolve, 5));
        state = await service.getSessionState({
          ...owner,
          sessionId: challenge.sessionId,
        });
      }

      expect(state.status).toBe(LinkedInLoginSessionStatus.AUTHENTICATED);
      expect(createChannelMock).toHaveBeenCalledTimes(1);
    });

    describe('with a remote browser endpoint', () => {
      const remoteEndpoint = 'ws://linkedin-browser:3000/secret-token';
      const previousEndpoint = process.env.LINKEDIN_BROWSER_WS_ENDPOINT;

      beforeEach(() => {
        process.env.LINKEDIN_BROWSER_WS_ENDPOINT = remoteEndpoint;
      });

      afterEach(() => {
        if (previousEndpoint === undefined) {
          delete process.env.LINKEDIN_BROWSER_WS_ENDPOINT;
        } else {
          process.env.LINKEDIN_BROWSER_WS_ENDPOINT = previousEndpoint;
        }
      });

      it('connects to it instead of launching Chromium', async () => {
        await startSession();

        expect(chromium.connect).toHaveBeenCalledWith(
          remoteEndpoint,
          expect.objectContaining({ timeout: expect.any(Number) }),
        );
        expect(chromium.launch).not.toHaveBeenCalled();
      });

      it('reports an unreachable browser service without leaking the endpoint', async () => {
        (chromium.connect as jest.Mock).mockRejectedValueOnce(
          new Error(`connect ECONNREFUSED ${remoteEndpoint}`),
        );

        const error = await startSession().catch((caught) => caught);

        expect(error).toBeInstanceOf(LinkedInChannelException);
        expect(error.message).toContain('sign-in browser is unreachable');
        expect(error.message).not.toContain('secret-token');
      });
    });

    it('reuses one browser process across sessions and isolates sessions by owner', async () => {
      pressSequentiallyMock.mockImplementation(async (text: string) => {
        if (text === 'secret-password') {
          currentPage = EMAIL_PIN_PAGE;
        }
      });

      const first = await startSession();

      currentPage = LOGIN_PAGE;

      await startSession({ workspaceId: 'ws-2', userWorkspaceId: 'uw-2' });

      expect(chromium.launch).toHaveBeenCalledTimes(1);

      await expect(
        service.getSessionState({
          sessionId: first.sessionId,
          workspaceId: 'ws-1',
          userWorkspaceId: 'uw-other',
        }),
      ).rejects.toMatchObject({
        code: LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      });

      await service.cancelSession({
        sessionId: first.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      await expect(
        service.getSessionState({
          sessionId: first.sessionId,
          workspaceId: 'ws-1',
          userWorkspaceId: 'uw-1',
        }),
      ).rejects.toMatchObject({
        code: LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      });
    });
  });
});
