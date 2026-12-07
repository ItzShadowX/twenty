import { randomUUID } from 'node:crypto';
import * as http from 'node:http';
import * as https from 'node:https';
import { type Duplex } from 'node:stream';
import * as tls from 'node:tls';

import { Injectable, Logger } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { isDefined, isPlainObject } from 'twenty-shared/utils';

import {
  LINKEDIN_DEFAULT_USER_AGENT,
  LINKEDIN_MAX_CONVERSATIONS_PER_SYNC,
  LINKEDIN_MESSENGER_CONVERSATIONS_QUERY_ID,
  LINKEDIN_MESSENGER_MESSAGES_QUERY_ID,
  LINKEDIN_REQUEST_TIMEOUT_MS,
  LINKEDIN_VOYAGER_BASE_URL,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import {
  type LinkedInClientOptions,
  type LinkedInConversationSummary,
  type LinkedInCredentials,
  type LinkedInParticipantInfo,
  type LinkedInProfile,
  type LinkedInVoyagerMessage,
} from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';
import {
  encodeRestLiParam,
  extractCsrfTokenFromJsessionId,
  parseVoyagerConversationsResponse,
  parseVoyagerEventsResponse,
  parseVoyagerMeResponse,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

// Minimal HTTP CONNECT tunnel agent so optional residential proxies work without extra deps
class HttpConnectHttpsAgent extends https.Agent {
  private readonly proxyUrl: URL;

  constructor(proxyUrl: string) {
    super({ keepAlive: false });
    this.proxyUrl = new URL(proxyUrl);
  }

  override createConnection(
    options: http.ClientRequestArgs,
    callback?: (err: Error | null, stream: Duplex) => void,
  ): Duplex {
    const targetHost = options.host ?? options.hostname ?? 'www.linkedin.com';
    const targetPort = Number(options.port ?? 443);
    const proxyPort = Number(
      this.proxyUrl.port || (this.proxyUrl.protocol === 'https:' ? 443 : 80),
    );
    const headers: Record<string, string> = {
      Host: `${targetHost}:${targetPort}`,
    };

    if (
      isNonEmptyString(this.proxyUrl.username) ||
      isNonEmptyString(this.proxyUrl.password)
    ) {
      const credentials = Buffer.from(
        `${decodeURIComponent(this.proxyUrl.username)}:${decodeURIComponent(this.proxyUrl.password)}`,
      ).toString('base64');

      headers['Proxy-Authorization'] = `Basic ${credentials}`;
    }

    const requestFn =
      this.proxyUrl.protocol === 'https:' ? https.request : http.request;

    const connectReq = requestFn({
      host: this.proxyUrl.hostname,
      port: proxyPort,
      method: 'CONNECT',
      path: `${targetHost}:${targetPort}`,
      headers,
      timeout: LINKEDIN_REQUEST_TIMEOUT_MS,
    });

    connectReq.on('connect', (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        callback?.(
          new Error(`Proxy CONNECT failed with HTTP ${res.statusCode ?? 0}`),
          undefined as unknown as Duplex,
        );

        return;
      }

      const tlsSocket = tls.connect({
        socket,
        servername: targetHost,
      });

      callback?.(null, tlsSocket);
    });

    connectReq.on('timeout', () => {
      connectReq.destroy();
      callback?.(
        new Error('Proxy CONNECT timed out'),
        undefined as unknown as Duplex,
      );
    });

    connectReq.on('error', (error) => {
      callback?.(error, undefined as unknown as Duplex);
    });

    connectReq.end();

    return undefined as unknown as Duplex;
  }
}

@Injectable()
export class LinkedInVoyagerClientService {
  private readonly logger = new Logger(LinkedInVoyagerClientService.name);

  async verifySession(
    credentials: LinkedInCredentials,
    options?: LinkedInClientOptions,
  ): Promise<LinkedInProfile> {
    const data = await this.request<unknown>({
      method: 'GET',
      path: '/me',
      credentials,
      options,
    });

    try {
      return parseVoyagerMeResponse(data);
    } catch (error) {
      throw new LinkedInChannelException(
        error instanceof Error ? error.message : 'Invalid /me response',
        LinkedInChannelExceptionCode.INVALID_COOKIES,
      );
    }
  }

  async fetchConversations(
    credentials: LinkedInCredentials,
    memberUrn: string,
    options?: LinkedInClientOptions,
  ): Promise<LinkedInConversationSummary[]> {
    const mailboxUrn = toLinkedInMailboxUrn(memberUrn);
    const data = await this.request<unknown>({
      method: 'GET',
      path: `/voyagerMessagingGraphQL/graphql?queryId=${LINKEDIN_MESSENGER_CONVERSATIONS_QUERY_ID}&variables=(mailboxUrn:${encodeRestLiParam(mailboxUrn)})`,
      credentials,
      options,
      acceptHeader: 'application/graphql',
    });

    return parseVoyagerConversationsResponse(data).slice(
      0,
      LINKEDIN_MAX_CONVERSATIONS_PER_SYNC,
    );
  }

  async fetchConversationEvents(
    credentials: LinkedInCredentials,
    conversationUrn: string,
    participants: LinkedInParticipantInfo[],
    options?: LinkedInClientOptions,
  ): Promise<LinkedInVoyagerMessage[]> {
    const data = await this.request<unknown>({
      method: 'GET',
      path: `/voyagerMessagingGraphQL/graphql?queryId=${LINKEDIN_MESSENGER_MESSAGES_QUERY_ID}&variables=(conversationUrn:${encodeRestLiParam(conversationUrn)})`,
      credentials,
      options,
      acceptHeader: 'application/graphql',
    });

    return parseVoyagerEventsResponse(data, conversationUrn, participants);
  }

  async resolveProfileUrnByVanity(
    credentials: LinkedInCredentials,
    vanitySlug: string,
    options?: LinkedInClientOptions,
  ): Promise<{ profileUrn: string; fullName: string }> {
    const encodedVanity = encodeURIComponent(vanitySlug);
    const data = await this.request<unknown>({
      method: 'GET',
      path: `/identity/dash/profiles?q=memberIdentity&memberIdentity=${encodedVanity}`,
      credentials,
      options,
    });

    if (isPlainObject(data)) {
      const elements = Array.isArray(data.elements)
        ? data.elements
        : Array.isArray(data.included)
          ? data.included
          : [];
      const first = elements.find(
        (item) => isPlainObject(item) && typeof item.entityUrn === 'string',
      ) as Record<string, unknown> | undefined;

      if (isDefined(first) && typeof first.entityUrn === 'string') {
        const firstName =
          typeof first.firstName === 'string' ? first.firstName : '';
        const lastName =
          typeof first.lastName === 'string' ? first.lastName : '';
        const fullName = `${firstName} ${lastName}`.trim() || vanitySlug;

        return { profileUrn: first.entityUrn, fullName };
      }
    }

    throw new LinkedInChannelException(
      `Could not resolve LinkedIn profile URN for ${vanitySlug}`,
      LinkedInChannelExceptionCode.RECIPIENT_NOT_FOUND,
    );
  }

  async sendReplyToConversation(
    credentials: LinkedInCredentials,
    memberUrn: string,
    conversationUrn: string,
    text: string,
    options?: LinkedInClientOptions,
  ): Promise<{ externalId: string; sentAt: string }> {
    const mailboxUrn = toLinkedInMailboxUrn(memberUrn);
    const originToken = randomUUID();
    const data = await this.request<unknown>({
      method: 'POST',
      path: '/voyagerMessagingDashMessengerMessages?action=createMessage',
      credentials,
      options,
      body: {
        dedupeByClientGeneratedToken: false,
        mailboxUrn,
        message: {
          body: { attributes: [], text },
          conversationUrn,
          originToken,
          renderContentUnions: [],
        },
        trackingId: originToken.slice(0, 16),
      },
    });

    const value =
      isPlainObject(data) && isPlainObject(data.value) ? data.value : null;
    const externalId =
      isDefined(value) && typeof value.backendEventUrn === 'string'
        ? value.backendEventUrn
        : isDefined(value) && typeof value.eventUrn === 'string'
          ? value.eventUrn
          : `linkedin-sent:${originToken}`;
    const createdAtMs =
      isDefined(value) && typeof value.createdAt === 'number'
        ? value.createdAt
        : Date.now();

    return {
      externalId,
      sentAt: new Date(createdAtMs).toISOString(),
    };
  }

  async startConversationWithRecipient(
    credentials: LinkedInCredentials,
    memberUrn: string,
    recipientProfileUrn: string,
    text: string,
    options?: LinkedInClientOptions,
  ): Promise<{
    conversationUrn: string;
    externalId: string;
    sentAt: string;
  }> {
    const mailboxUrn = toLinkedInMailboxUrn(memberUrn);
    const originToken = randomUUID();
    const data = await this.request<unknown>({
      method: 'POST',
      path: '/voyagerMessagingDashMessengerMessages?action=createMessage',
      credentials,
      options,
      body: {
        dedupeByClientGeneratedToken: false,
        hostRecipientUrns: [toLinkedInMailboxUrn(recipientProfileUrn)],
        mailboxUrn,
        message: {
          body: { attributes: [], text },
          originToken,
          renderContentUnions: [],
        },
        trackingId: originToken.slice(0, 16),
      },
    });

    const value =
      isPlainObject(data) && isPlainObject(data.value) ? data.value : null;
    const conversationUrn =
      isDefined(value) && typeof value.conversationUrn === 'string'
        ? value.conversationUrn
        : `urn:li:msg_conversation:(${mailboxUrn},${originToken})`;
    const externalId =
      isDefined(value) && typeof value.backendEventUrn === 'string'
        ? value.backendEventUrn
        : isDefined(value) && typeof value.eventUrn === 'string'
          ? value.eventUrn
          : `linkedin-sent:${originToken}`;
    const createdAtMs =
      isDefined(value) && typeof value.createdAt === 'number'
        ? value.createdAt
        : Date.now();

    return {
      conversationUrn,
      externalId,
      sentAt: new Date(createdAtMs).toISOString(),
    };
  }

  private async request<TResponse>({
    method,
    path,
    credentials,
    options,
    body,
    acceptHeader = 'application/vnd.linkedin.normalized+json+2.1',
  }: {
    method: 'GET' | 'POST';
    path: string;
    credentials: LinkedInCredentials;
    options?: LinkedInClientOptions;
    body?: Record<string, unknown>;
    acceptHeader?: string;
  }): Promise<TResponse> {
    const csrfToken = extractCsrfTokenFromJsessionId(credentials.jsessionId);
    const userAgent = isNonEmptyString(options?.userAgent)
      ? options.userAgent.trim()
      : LINKEDIN_DEFAULT_USER_AGENT;

    const config: AxiosRequestConfig = {
      method,
      url: `${LINKEDIN_VOYAGER_BASE_URL}${path}`,
      timeout: LINKEDIN_REQUEST_TIMEOUT_MS,
      maxRedirects: 0,
      validateStatus: (status) => status >= 200 && status < 300,
      headers: {
        Accept: acceptHeader,
        'Accept-Language': 'en-US,en;q=0.9',
        'Content-Type': 'application/json',
        Cookie: `li_at=${credentials.liAt.trim()}; JSESSIONID="${csrfToken}"`,
        'csrf-token': csrfToken,
        Referer: 'https://www.linkedin.com/messaging/',
        'User-Agent': userAgent,
        'x-li-lang': 'en_US',
        'x-restli-protocol-version': '2.0.0',
      },
      ...(isDefined(body) ? { data: body } : {}),
    };

    if (isNonEmptyString(options?.proxyUrl)) {
      try {
        config.httpsAgent = new HttpConnectHttpsAgent(options.proxyUrl.trim());
        config.proxy = false;
      } catch (error) {
        throw new LinkedInChannelException(
          `Invalid proxy URL: ${error instanceof Error ? error.message : String(error)}`,
          LinkedInChannelExceptionCode.PROXY_ERROR,
        );
      }
    }

    try {
      const response = await axios.request<TResponse>(config);

      return response.data;
    } catch (error) {
      throw this.mapAxiosError(error, isNonEmptyString(options?.proxyUrl));
    }
  }

  private mapAxiosError(
    error: unknown,
    hasProxy: boolean,
  ): LinkedInChannelException {
    if (error instanceof LinkedInChannelException) {
      return error;
    }

    if (error instanceof AxiosError) {
      const status = error.response?.status;
      const rawHeaders = error.response?.headers as
        | (Record<string, unknown> & { get?: (name: string) => unknown })
        | undefined;
      const locationValue =
        typeof rawHeaders?.get === 'function'
          ? rawHeaders.get('location')
          : (rawHeaders?.location ?? rawHeaders?.Location);
      const locationHeader = String(locationValue ?? '');

      if (
        status === 999 ||
        locationHeader.includes('/checkpoint') ||
        locationHeader.includes('/uas/login')
      ) {
        this.logger.warn(
          `LinkedIn checkpoint or anti-automation status (${status ?? 'redirect'}) encountered`,
        );

        return new LinkedInChannelException(
          `LinkedIn checkpoint or block encountered (status ${status ?? 'redirect'})`,
          LinkedInChannelExceptionCode.CHECKPOINT_REQUIRED,
          { shouldTripCircuitBreaker: true },
        );
      }

      if (status === 401 || status === 403) {
        return new LinkedInChannelException(
          `LinkedIn rejected session cookies with HTTP ${status}`,
          LinkedInChannelExceptionCode.INVALID_COOKIES,
          { shouldTripCircuitBreaker: true },
        );
      }

      if (status === 429) {
        return new LinkedInChannelException(
          'LinkedIn returned HTTP 429 rate limit',
          LinkedInChannelExceptionCode.RATE_LIMITED,
          { shouldTripCircuitBreaker: true },
        );
      }

      if (hasProxy && !isDefined(status)) {
        return new LinkedInChannelException(
          `LinkedIn proxy request failed: ${error.message}`,
          LinkedInChannelExceptionCode.PROXY_ERROR,
        );
      }

      return new LinkedInChannelException(
        `LinkedIn Voyager request failed (${status ?? error.code ?? 'network'}): ${error.message}`,
        LinkedInChannelExceptionCode.API_ERROR,
      );
    }

    return new LinkedInChannelException(
      error instanceof Error ? error.message : String(error),
      LinkedInChannelExceptionCode.API_ERROR,
    );
  }
}
