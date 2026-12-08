import axios, { AxiosError, AxiosHeaders } from 'axios';

import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';

describe('LinkedInVoyagerClientService', () => {
  let service: LinkedInVoyagerClientService;
  let requestSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.restoreAllMocks();
    requestSpy = jest.spyOn(axios, 'request');
    service = new LinkedInVoyagerClientService();
  });

  const credentials = {
    liAt: 'test-li-at',
    jsessionId: '"ajax:123456"',
  };

  it('verifies session and sends csrf-token header without quotes', async () => {
    requestSpy.mockResolvedValue({
      status: 200,
      headers: {},
      data: {
        miniProfile: {
          entityUrn: 'urn:li:fs_miniProfile:ACoAAA',
          publicIdentifier: 'founder-handle',
          firstName: 'Founder',
          lastName: 'Person',
        },
      },
    });

    const profile = await service.verifySession(credentials);

    expect(profile.profileUrl).toBe(
      'https://www.linkedin.com/in/founder-handle',
    );
    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          'csrf-token': 'ajax:123456',
          Cookie: 'li_at=test-li-at; JSESSIONID="ajax:123456"',
        }),
      }),
    );
  });

  it('trips circuit breaker on HTTP 999 / checkpoint responses', async () => {
    const error = new AxiosError('Request failed with status code 999');

    error.response = {
      status: 999,
      statusText: 'Request denied',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: {},
    };
    requestSpy.mockRejectedValue(error);

    try {
      await service.verifySession(credentials);
      fail('Expected LinkedInChannelException');
    } catch (caught) {
      expect(caught).toBeInstanceOf(LinkedInChannelException);
      expect((caught as LinkedInChannelException).code).toBe(
        LinkedInChannelExceptionCode.CHECKPOINT_REQUIRED,
      );
      expect(
        (caught as LinkedInChannelException).shouldTripCircuitBreaker,
      ).toBe(true);
    }
  });

  it('trips circuit breaker on HTTP 401 expired session', async () => {
    const error = new AxiosError('Unauthorized');

    error.response = {
      status: 401,
      statusText: 'Unauthorized',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: {},
    };
    requestSpy.mockRejectedValue(error);

    try {
      await service.verifySession(credentials);
      fail('Expected LinkedInChannelException');
    } catch (caught) {
      expect(caught).toBeInstanceOf(LinkedInChannelException);
      expect((caught as LinkedInChannelException).code).toBe(
        LinkedInChannelExceptionCode.INVALID_COOKIES,
      );
      expect(
        (caught as LinkedInChannelException).shouldTripCircuitBreaker,
      ).toBe(true);
    }
  });

  it('trips circuit breaker when redirected to /checkpoint/', async () => {
    const error = new AxiosError('Request failed with status code 302');

    error.response = {
      status: 302,
      statusText: 'Found',
      headers: new AxiosHeaders({
        location: 'https://www.linkedin.com/checkpoint/challenge/123',
      }),
      config: { headers: new AxiosHeaders() },
      data: {},
    };
    requestSpy.mockRejectedValue(error);

    await expect(service.verifySession(credentials)).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.CHECKPOINT_REQUIRED,
      shouldTripCircuitBreaker: true,
    });
  });

  it('extracts canonical conversationUrn and backendEventUrn from normalized createMessage response', async () => {
    requestSpy.mockResolvedValue({
      status: 200,
      headers: {},
      data: {
        data: {
          value: {
            backendConversationUrn: 'urn:li:messagingThread:2-abc123==',
            backendEventUrn: 'urn:li:messagingMessage:2-msg456==',
            createdAt: 1796645043226,
          },
        },
        included: [],
      },
    });

    const result = await service.startConversationWithRecipient(
      credentials,
      'urn:li:fsd_profile:ACoAAA',
      'urn:li:fsd_profile:ACoBBB',
      'Hello!',
    );

    expect(result).toEqual({
      conversationUrn:
        'urn:li:msg_conversation:(urn:li:fsd_profile:ACoAAA,2-abc123==)',
      externalId: 'urn:li:messagingMessage:2-msg456==',
      sentAt: new Date(1796645043226).toISOString(),
    });
  });

  it('extracts conversationUrn and backendUrn from included entities when data.value omits them', async () => {
    requestSpy.mockResolvedValue({
      status: 200,
      headers: {},
      data: {
        data: {
          value: {},
        },
        included: [
          {
            entityUrn:
              'urn:li:msg_message:(urn:li:fsd_profile:ACoAAA,2-msg789==)',
            backendUrn: 'urn:li:messagingMessage:2-msg789==',
            '*conversation':
              'urn:li:msg_conversation:(urn:li:fsd_profile:ACoAAA,2-conv999==)',
            deliveredAt: 1796645050000,
          },
        ],
      },
    });

    const result = await service.sendReplyToConversation(
      credentials,
      'urn:li:fsd_profile:ACoAAA',
      'urn:li:msg_conversation:(urn:li:fsd_profile:ACoAAA,2-conv999==)',
      'Reply!',
    );

    expect(result).toEqual({
      externalId: 'urn:li:messagingMessage:2-msg789==',
      sentAt: new Date(1796645050000).toISOString(),
    });
  });

  it('sends companion cookies, sec-ch-ua headers, and dynamic queryId when configured', async () => {
    requestSpy.mockResolvedValue({
      status: 200,
      headers: {},
      data: { data: { messengerConversationsBySyncToken: { elements: [] } } },
    });

    await service.fetchConversations(
      {
        ...credentials,
        extraCookies: { bcookie: '"v=2&abc"', lidc: '"b=OB01"' },
      },
      'urn:li:fsd_profile:ACoAAA',
      {
        secChUa: '"Chromium";v="134"',
        secChUaPlatform: '"Windows"',
        conversationsQueryId: 'messengerConversations.customhash999',
      },
    );

    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining(
          'queryId=messengerConversations.customhash999',
        ),
        headers: expect.objectContaining({
          Cookie:
            'li_at=test-li-at; JSESSIONID="ajax:123456"; bcookie="v=2&abc"; lidc="b=OB01"',
          'sec-ch-ua': '"Chromium";v="134"',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Windows"',
        }),
      }),
    );
  });

  it('resolves vanity profile URL from opaque member URN', async () => {
    requestSpy.mockResolvedValue({
      status: 200,
      headers: {},
      data: {
        included: [{ publicIdentifier: 'clarovix-video-editor-50632a412' }],
      },
    });

    const vanityUrl = await service.resolveProfileVanityByMemberUrn(
      credentials,
      'urn:li:fsd_profile:ACoAAGKoLFYb2w_6jLNy8Gkm58-FuY66OrwImqc',
    );

    expect(vanityUrl).toBe(
      'https://www.linkedin.com/in/clarovix-video-editor-50632a412',
    );
  });

  it('sends a LinkedIn connection invitation and enforces the 300-character note limit', async () => {
    requestSpy.mockResolvedValue({
      status: 200,
      headers: {},
      data: {
        data: {
          value: {
            invitationUrn: 'urn:li:fsd_invitation:123',
          },
        },
      },
    });

    const result = await service.sendConnectionRequest(
      credentials,
      'urn:li:fsd_profile:ACoBBB',
      'Great to meet you!',
    );

    expect(result).toEqual({ invitationUrn: 'urn:li:fsd_invitation:123' });
    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        url: expect.stringContaining(
          'voyagerRelationshipsDashMemberRelationships?action=verifyQuotaAndCreateV2',
        ),
        data: {
          invitee: {
            inviteeUnion: {
              memberProfile: 'urn:li:fsd_profile:ACoBBB',
            },
          },
          customMessage: 'Great to meet you!',
        },
      }),
    );

    await expect(
      service.sendConnectionRequest(
        credentials,
        'urn:li:fsd_profile:ACoBBB',
        'x'.repeat(301),
      ),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.INVALID_INPUT,
    });
  });

  it('maps ALREADY_CONNECTED and CANT_RESEND_YET HTTP 400 responses cleanly', async () => {
    requestSpy.mockRejectedValueOnce(
      new AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never,
        data: { data: { status: 400, code: 'CANT_RESEND_YET' } },
      }),
    );

    await expect(
      service.sendConnectionRequest(credentials, 'urn:li:fsd_profile:ACoBBB'),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.INVALID_INPUT,
      message: expect.stringContaining('already pending'),
    });

    requestSpy.mockRejectedValueOnce(
      new AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never,
        data: { data: { status: 400, code: 'ALREADY_CONNECTED' } },
      }),
    );

    await expect(
      service.sendConnectionRequest(credentials, 'urn:li:fsd_profile:ACoBBB'),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.INVALID_INPUT,
      message: expect.stringContaining('Already connected'),
    });
  });

  it('blocks SSRF private/loopback proxy URLs', async () => {
    await expect(
      service.verifySession(credentials, {
        proxyUrl: 'http://127.0.0.1:8080',
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.PROXY_ERROR,
    });

    await expect(
      service.verifySession(credentials, {
        proxyUrl: 'http://169.254.169.254:80',
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.PROXY_ERROR,
    });
  });

  it('resolves profile URN from normalized included array and ignores non-profile URNs', async () => {
    requestSpy.mockResolvedValueOnce({
      status: 200,
      headers: {},
      data: {
        elements: [],
        included: [
          {
            entityUrn: 'urn:li:fsd_company:999',
            name: 'Acme',
          },
          {
            entityUrn: 'urn:li:fsd_profile:ACoTARGET',
            publicIdentifier: 'ada-lovelace',
            firstName: 'Ada',
            lastName: 'Lovelace',
          },
        ],
      },
    });

    const resolved = await service.resolveProfileUrnByVanity(
      credentials,
      'ada-lovelace',
    );

    expect(resolved).toEqual({
      profileUrn: 'urn:li:fsd_profile:ACoTARGET',
      fullName: 'Ada Lovelace',
    });
  });

  it('trips circuit breaker on /login redirect and avoids tripping on non-auth 403 recipient blocks', async () => {
    requestSpy.mockRejectedValueOnce(
      new AxiosError('Found', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 302,
        statusText: 'Found',
        headers: { location: 'https://www.linkedin.com/authwall' },
        config: {} as never,
        data: {},
      }),
    );

    await expect(service.verifySession(credentials)).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.CHECKPOINT_REQUIRED,
      shouldTripCircuitBreaker: true,
    });

    requestSpy.mockRejectedValueOnce(
      new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 403,
        statusText: 'Forbidden',
        headers: {},
        config: {} as never,
        data: { message: 'Member cannot be messaged' },
      }),
    );

    await expect(
      service.sendConnectionRequest(
        credentials,
        'urn:li:fsd_profile:ACoBLOCKED',
      ),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.API_ERROR,
      shouldTripCircuitBreaker: false,
    });
  });

  it('throws API_ERROR on HTTP 200 GraphQL errors instead of silently returning empty results', async () => {
    requestSpy.mockResolvedValueOnce({
      status: 200,
      headers: {},
      data: {
        data: null,
        errors: [{ message: 'Invalid queryId' }],
      },
    });

    await expect(
      service.fetchConversations(credentials, 'urn:li:fsd_profile:ACoAAA'),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.API_ERROR,
      shouldTripCircuitBreaker: false,
    });
  });

  it('does not trip permanent auth circuit breaker on HTTP 429 and omits Content-Type on GET', async () => {
    requestSpy.mockRejectedValueOnce(
      new AxiosError(
        'Too Many Requests',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: {},
          config: {} as never,
          data: {},
        },
      ),
    );

    await expect(
      service.fetchConversations(credentials, 'urn:li:fsd_profile:ACoAAA'),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
      shouldTripCircuitBreaker: false,
    });

    const calledConfig = requestSpy.mock.calls[0]?.[0] as {
      headers?: Record<string, string>;
    };

    expect(calledConfig.headers?.['Content-Type']).toBeUndefined();
  });
});
