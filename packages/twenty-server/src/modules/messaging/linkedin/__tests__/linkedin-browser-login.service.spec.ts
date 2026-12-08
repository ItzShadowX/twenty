import { chromium } from 'playwright-core';
import { type Repository } from 'typeorm';

import { type MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { type LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { LinkedInChannelExceptionCode } from 'src/modules/messaging/linkedin/linkedin.exception';
import {
  classifyBrowserLaunchError,
  deriveClientHintsFromUserAgent,
  extractLinkedInQueryIdsFromUrl,
  isAllowedBrowserLoginRequestUrl,
  isAuthenticatedLinkedInUrl,
  LinkedInBrowserLoginService,
  parsePlaywrightProxyConfig,
  resolveChromiumExecutablePath,
} from 'src/modules/messaging/linkedin/services/linkedin-browser-login.service';
import { type LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import { type LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';
import {
  LinkedInLoginInputType,
  LinkedInLoginSessionStatus,
} from 'src/modules/messaging/linkedin/types/linkedin-login-session.type';

jest.mock('playwright-core', () => ({
  chromium: {
    launch: jest.fn(),
  },
}));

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

  describe('isAllowedBrowserLoginRequestUrl', () => {
    it('allows LinkedIn HTTPS requests and blocks internal/non-allowlisted hosts', () => {
      expect(
        isAllowedBrowserLoginRequestUrl('https://www.linkedin.com/login'),
      ).toBe(true);
      expect(
        isAllowedBrowserLoginRequestUrl('https://static.licdn.com/app.js'),
      ).toBe(true);
      expect(
        isAllowedBrowserLoginRequestUrl('http://127.0.0.1:3000/graphql'),
      ).toBe(false);
      expect(
        isAllowedBrowserLoginRequestUrl(
          'http://169.254.169.254/latest/meta-data/',
        ),
      ).toBe(false);
      expect(
        isAllowedBrowserLoginRequestUrl('https://evil.example.com/phish'),
      ).toBe(false);
      expect(
        isAllowedBrowserLoginRequestUrl(
          'https://challenges.cloudflare.com/turnstile/v0/api.js',
        ),
      ).toBe(true);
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

    it('rejects unsupported proxy protocols and internal IP addresses', () => {
      expect(() =>
        parsePlaywrightProxyConfig('socks5://proxy.test:1080'),
      ).toThrow('Only http:// and https:// proxy URLs are supported');

      expect(() => parsePlaywrightProxyConfig('http://127.0.0.1:8080')).toThrow(
        /restricted internal/,
      );
    });
  });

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
      expect(isAuthenticatedLinkedInUrl('https://example.com/feed')).toBe(
        false,
      );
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

  describe('session lifecycle', () => {
    let service: LinkedInBrowserLoginService;
    let createChannelMock: jest.Mock;
    let updateChannelMock: jest.Mock;
    let browserCloseMock: jest.Mock;
    let contextCookiesMock: jest.Mock;
    let currentUrl: string;

    beforeEach(() => {
      jest.useRealTimers();
      jest.restoreAllMocks();
      currentUrl = 'https://www.linkedin.com/login';
      browserCloseMock = jest.fn().mockResolvedValue(undefined);
      contextCookiesMock = jest.fn().mockResolvedValue([]);

      const mockCdpSession = {
        on: jest.fn(),
        send: jest.fn().mockResolvedValue(undefined),
        detach: jest.fn().mockResolvedValue(undefined),
      };

      const mockPage = {
        addInitScript: jest.fn().mockResolvedValue(undefined),
        on: jest.fn(),
        goto: jest.fn().mockResolvedValue(undefined),
        url: jest.fn(() => currentUrl),
        screenshot: jest.fn().mockResolvedValue(Buffer.from('fake-jpeg')),
        mouse: {
          click: jest.fn().mockResolvedValue(undefined),
          move: jest.fn().mockResolvedValue(undefined),
          down: jest.fn().mockResolvedValue(undefined),
          up: jest.fn().mockResolvedValue(undefined),
          wheel: jest.fn().mockResolvedValue(undefined),
        },
        keyboard: {
          insertText: jest.fn().mockResolvedValue(undefined),
          press: jest.fn().mockResolvedValue(undefined),
        },
        reload: jest.fn().mockResolvedValue(undefined),
        goBack: jest.fn().mockResolvedValue(undefined),
      };

      const mockContext = {
        newPage: jest.fn().mockResolvedValue(mockPage),
        newCDPSession: jest.fn().mockResolvedValue(mockCdpSession),
        cookies: contextCookiesMock,
        close: jest.fn().mockResolvedValue(undefined),
      };

      const mockBrowser = {
        newContext: jest.fn().mockResolvedValue(mockContext),
        close: browserCloseMock,
      };

      (chromium.launch as jest.Mock).mockResolvedValue(mockBrowser);

      createChannelMock = jest.fn().mockResolvedValue({
        id: 'channel-1',
        handle: 'https://www.linkedin.com/in/test-user',
      } as LinkedInChannelDTO);
      updateChannelMock = jest.fn();

      service = new LinkedInBrowserLoginService(
        { findOne: jest.fn() } as unknown as Repository<MessageChannelEntity>,
        {
          buildClientOptions: jest.fn(),
        } as unknown as LinkedInChannelCredentialsService,
        {
          createChannel: createChannelMock,
          updateChannel: updateChannelMock,
        } as unknown as LinkedInChannelMetadataService,
      );
    });

    afterEach(async () => {
      await service.onModuleDestroy();
      jest.useFakeTimers();
    });

    it('enforces ownership isolation across users and workspaces', async () => {
      const started = await service.startSession({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      expect(started.status).toBe(LinkedInLoginSessionStatus.ACTIVE);
      expect(started.screenshotBase64).toBe(
        Buffer.from('fake-jpeg').toString('base64'),
      );

      await expect(
        service.getSessionState({
          sessionId: started.sessionId,
          workspaceId: 'ws-1',
          userWorkspaceId: 'uw-other',
        }),
      ).rejects.toMatchObject({
        code: LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      });
    });

    it('auto-completes, saves cookies, and closes browser once feed loads with cookies', async () => {
      const started = await service.startSession({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        displayName: 'Founder',
        dailySendLimit: 20,
      });

      currentUrl = 'https://www.linkedin.com/feed/';
      contextCookiesMock.mockResolvedValue([
        { name: 'li_at', value: 'cookie-li-at' },
        { name: 'JSESSIONID', value: '"ajax:12345"' },
      ]);

      const updated = await service.getSessionState({
        sessionId: started.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      expect(updated.status).toBe(LinkedInLoginSessionStatus.AUTHENTICATED);
      expect(updated.channel?.id).toBe('channel-1');
      expect(createChannelMock).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceId: 'ws-1',
          userWorkspaceId: 'uw-1',
          liAt: 'cookie-li-at',
          jsessionId: '"ajax:12345"',
          displayName: 'Founder',
          dailySendLimit: 20,
        }),
      );
      expect(browserCloseMock).toHaveBeenCalledTimes(1);
    });

    it('forwards input events and closes browser on cancel', async () => {
      const started = await service.startSession({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      const afterInput = await service.sendInput({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        input: {
          sessionId: started.sessionId,
          type: LinkedInLoginInputType.CLICK,
          x: 200,
          y: 300,
        },
      });

      expect(afterInput.status).toBe(LinkedInLoginSessionStatus.ACTIVE);

      await service.sendInput({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        input: {
          sessionId: started.sessionId,
          type: LinkedInLoginInputType.MOUSE_DOWN,
          x: 100,
          y: 120,
        },
      });
      await service.sendInput({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        input: {
          sessionId: started.sessionId,
          type: LinkedInLoginInputType.MOUSE_MOVE,
          x: 180,
          y: 120,
        },
      });
      await service.sendInput({
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
        input: {
          sessionId: started.sessionId,
          type: LinkedInLoginInputType.MOUSE_UP,
          x: 180,
          y: 120,
        },
      });

      await service.cancelSession({
        sessionId: started.sessionId,
        workspaceId: 'ws-1',
        userWorkspaceId: 'uw-1',
      });

      expect(browserCloseMock).toHaveBeenCalledTimes(1);
    });
  });
});
