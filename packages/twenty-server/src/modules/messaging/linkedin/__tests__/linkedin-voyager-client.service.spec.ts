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
});
