import { randomUUID } from 'node:crypto';
import * as http from 'node:http';
import * as https from 'node:https';
import { type Duplex } from 'node:stream';
import * as tls from 'node:tls';

import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { isDefined, isPlainObject } from 'twenty-shared/utils';

import { createSsrfSafeAgent } from 'src/engine/core-modules/secure-http-client/utils/create-ssrf-safe-agent.util';
import {
  LINKEDIN_CONNECTION_NOTE_MAX_LENGTH,
  LINKEDIN_DEFAULT_USER_AGENT,
  LINKEDIN_MAX_CONVERSATIONS_PER_SYNC,
  LINKEDIN_MESSENGER_CONVERSATIONS_QUERY_ID,
  LINKEDIN_MESSENGER_MESSAGES_QUERY_ID,
  LINKEDIN_PROXY_HEALTH_CHECK_TIMEOUT_MS,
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
  type LinkedInProxyIpInfo,
  type LinkedInVoyagerMessage,
} from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';
import {
  isValidLinkedInQueryId,
  parseAndValidateProxyUrlSync,
  safeDecodeURIComponent,
} from 'src/modules/messaging/linkedin/utils/linkedin-proxy-validation.util';
import {
  encodeRestLiParam,
  extractCsrfTokenFromJsessionId,
  normalizeLinkedInProfileUrl,
  parseVoyagerConversationsResponse,
  parseVoyagerCreateMessageResponse,
  parseVoyagerEventsResponse,
  parseVoyagerMeResponse,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

const LOGIN_REDIRECT_PREFIXES = [
  '/checkpoint',
  '/uas/login',
  '/login',
  '/authwall',
  '/challenge',
  '/m/login',
];

const AUTH_403_BODY_PATTERN =
  /csrf|unauthenticated|unauthorized|session|expired|invalid.*token/i;

// SSRF-safe HTTP CONNECT tunnel agent so optional residential proxies cannot target internal hosts
class HttpConnectHttpsAgent extends https.Agent {
  private readonly proxyUrl: URL;
  private readonly proxyTransportAgent: http.Agent;

  constructor(proxyUrl: string) {
    super({ keepAlive: false });
    this.proxyUrl = parseAndValidateProxyUrlSync(proxyUrl);
    this.proxyTransportAgent = createSsrfSafeAgent(
      this.proxyUrl.protocol === 'https:' ? 'https' : 'http',
      [],
    );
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
      const decodedUsername =
        safeDecodeURIComponent(this.proxyUrl.username) ??
        this.proxyUrl.username;
      const decodedPassword =
        safeDecodeURIComponent(this.proxyUrl.password) ??
        this.proxyUrl.password;
      const credentials = Buffer.from(
        `${decodedUsername}:${decodedPassword}`,
      ).toString('base64');

      headers['Proxy-Authorization'] = `Basic ${credentials}`;
    }

    let settled = false;
    const settle = (err: Error | null, stream?: Duplex) => {
      if (settled) {
        return;
      }

      settled = true;
      callback?.(err, stream as Duplex);
    };

    const requestFn =
      this.proxyUrl.protocol === 'https:' ? https.request : http.request;

    const connectReq = requestFn({
      host: this.proxyUrl.hostname,
      port: proxyPort,
      method: 'CONNECT',
      path: `${targetHost}:${targetPort}`,
      headers,
      agent: this.proxyTransportAgent,
      timeout: LINKEDIN_REQUEST_TIMEOUT_MS,
    });

    connectReq.on('connect', (res, socket, head) => {
      connectReq.setTimeout(0);

      if (res.statusCode !== 200) {
        socket.destroy();
        settle(
          new Error(`Proxy CONNECT failed with HTTP ${res.statusCode ?? 0}`),
        );

        return;
      }

      if (head.length > 0) {
        socket.unshift(head);
      }

      const tlsSocket = tls.connect({
        socket,
        servername: targetHost,
      });

      tlsSocket.once('error', () => {
        socket.destroy();
      });

      settle(null, tlsSocket);
    });

    connectReq.on('timeout', () => {
      connectReq.destroy();
      settle(new Error('Proxy CONNECT timed out'));
    });

    connectReq.on('error', (error) => {
      settle(error);
    });

    connectReq.end();

    return undefined as unknown as Duplex;
  }
  override destroy(): void {
    this.proxyTransportAgent.destroy();
    super.destroy();
  }
}

const MAX_CACHED_PROXY_AGENTS = 64;

@Injectable()
export class LinkedInVoyagerClientService implements OnModuleDestroy {
  private readonly logger = new Logger(LinkedInVoyagerClientService.name);
  private readonly proxyAgents = new Map<string, HttpConnectHttpsAgent>();

  onModuleDestroy(): void {
    for (const agent of this.proxyAgents.values()) {
      agent.destroy();
    }
    this.proxyAgents.clear();
  }

  private getOrCreateProxyAgent(proxyUrl: string): HttpConnectHttpsAgent {
    const trimmed = proxyUrl.trim();
    const cached = this.proxyAgents.get(trimmed);

    if (isDefined(cached)) {
      // Refresh LRU order so frequently used proxies are not evicted first
      this.proxyAgents.delete(trimmed);
      this.proxyAgents.set(trimmed, cached);

      return cached;
    }

    const agent = new HttpConnectHttpsAgent(trimmed);

    if (this.proxyAgents.size >= MAX_CACHED_PROXY_AGENTS) {
      const oldestKey = this.proxyAgents.keys().next().value;

      if (isDefined(oldestKey)) {
        const oldestAgent = this.proxyAgents.get(oldestKey);

        this.proxyAgents.delete(oldestKey);
        if (
          isDefined(oldestAgent) &&
          Object.keys(oldestAgent.sockets).length === 0 &&
          Object.keys(oldestAgent.requests).length === 0
        ) {
          oldestAgent.destroy();
        }
      }
    }

    this.proxyAgents.set(trimmed, agent);

    return agent;
  }

  private assertNoGraphqlErrors(
    data: unknown,
    expectedField:
      | 'messengerConversationsBySyncToken'
      | 'messengerMessagesBySyncToken',
  ): void {
    if (!isPlainObject(data)) {
      return;
    }

    const errors = Array.isArray(data.errors) ? data.errors : [];

    if (errors.length === 0) {
      return;
    }

    const graphData = isPlainObject(data.data) ? data.data : null;
    const hasExpectedPayload =
      isDefined(graphData) &&
      (isPlainObject(graphData[expectedField]) ||
        (expectedField === 'messengerConversationsBySyncToken' &&
          isPlainObject(graphData.messengerConversationsByCategoryQuery)));

    if (hasExpectedPayload) {
      return;
    }

    const firstMessage =
      isPlainObject(errors[0]) && typeof errors[0].message === 'string'
        ? errors[0].message
        : 'LinkedIn GraphQL query returned errors';

    throw new LinkedInChannelException(
      `LinkedIn Voyager GraphQL error (${expectedField}): ${firstMessage}`,
      LinkedInChannelExceptionCode.API_ERROR,
      {
        userFriendlyMessage: msg`LinkedIn rejected the sync query (query schema may have rotated). Reconnect your LinkedIn account or try again later.`,
      },
    );
  }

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
    const queryId = encodeURIComponent(
      this.resolveConversationsQueryId(options),
    );
    const data = await this.request<unknown>({
      method: 'GET',
      path: `/voyagerMessagingGraphQL/graphql?queryId=${queryId}&variables=(mailboxUrn:${encodeRestLiParam(mailboxUrn)})`,
      credentials,
      options,
      acceptHeader: 'application/graphql',
    });

    this.assertNoGraphqlErrors(data, 'messengerConversationsBySyncToken');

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
    const queryId = encodeURIComponent(this.resolveMessagesQueryId(options));
    const data = await this.request<unknown>({
      method: 'GET',
      path: `/voyagerMessagingGraphQL/graphql?queryId=${queryId}&variables=(conversationUrn:${encodeRestLiParam(conversationUrn)})`,
      credentials,
      options,
      acceptHeader: 'application/graphql',
    });

    this.assertNoGraphqlErrors(data, 'messengerMessagesBySyncToken');

    return parseVoyagerEventsResponse(data, conversationUrn, participants);
  }

  async resolveProfileVanityByMemberUrn(
    credentials: LinkedInCredentials,
    memberUrn: string,
    options?: LinkedInClientOptions,
  ): Promise<string | null> {
    const mailboxUrn = toLinkedInMailboxUrn(memberUrn);
    const memberId = mailboxUrn.replace(/^urn:li:fsd_profile:/i, '');

    if (!isNonEmptyString(memberId)) {
      return null;
    }

    try {
      const data = await this.request<unknown>({
        method: 'GET',
        path: `/identity/dash/profiles?q=memberIdentity&memberIdentity=${encodeURIComponent(memberId)}`,
        credentials,
        options,
      });

      if (!isPlainObject(data)) {
        return null;
      }

      const candidates = [
        ...(Array.isArray(data.elements) ? data.elements : []),
        ...(Array.isArray(data.included) ? data.included : []),
      ];

      for (const candidate of candidates) {
        if (
          isPlainObject(candidate) &&
          typeof candidate.publicIdentifier === 'string' &&
          isNonEmptyString(candidate.publicIdentifier.trim())
        ) {
          return normalizeLinkedInProfileUrl(candidate.publicIdentifier.trim());
        }
      }

      return null;
    } catch (error) {
      if (
        error instanceof LinkedInChannelException &&
        error.shouldTripCircuitBreaker
      ) {
        throw error;
      }

      return null;
    }
  }

  async checkProxyExitIp(
    proxyUrl: string,
  ): Promise<LinkedInProxyIpInfo | null> {
    if (!isNonEmptyString(proxyUrl.trim())) {
      return null;
    }

    let httpsAgent: HttpConnectHttpsAgent;

    try {
      httpsAgent = this.getOrCreateProxyAgent(proxyUrl);
    } catch {
      return null;
    }

    try {
      const response = await axios.request<unknown>({
        method: 'GET',
        url: 'https://ipwho.is/',
        timeout: LINKEDIN_PROXY_HEALTH_CHECK_TIMEOUT_MS,
        httpsAgent,
        proxy: false,
        validateStatus: (status) => status >= 200 && status < 300,
      });

      if (
        isPlainObject(response.data) &&
        typeof response.data.ip === 'string' &&
        isNonEmptyString(response.data.ip)
      ) {
        const country =
          typeof response.data.country === 'string' &&
          isNonEmptyString(response.data.country)
            ? response.data.country
            : null;

        return { ip: response.data.ip, country };
      }
    } catch {
      // Fall back to lightweight IP-only endpoint
    }

    try {
      const fallback = await axios.request<unknown>({
        method: 'GET',
        url: 'https://api.ipify.org?format=json',
        timeout: LINKEDIN_PROXY_HEALTH_CHECK_TIMEOUT_MS,
        httpsAgent,
        proxy: false,
        validateStatus: (status) => status >= 200 && status < 300,
      });

      if (
        isPlainObject(fallback.data) &&
        typeof fallback.data.ip === 'string' &&
        isNonEmptyString(fallback.data.ip)
      ) {
        return { ip: fallback.data.ip, country: null };
      }
    } catch {
      // Geo check is best-effort and never blocks messaging
    }

    return null;
  }

  private resolveConversationsQueryId(options?: LinkedInClientOptions): string {
    if (
      isNonEmptyString(options?.conversationsQueryId) &&
      isValidLinkedInQueryId(
        options.conversationsQueryId,
        'messengerConversations.',
      )
    ) {
      return options.conversationsQueryId.trim();
    }

    const fromEnv = process.env.LINKEDIN_MESSENGER_CONVERSATIONS_QUERY_ID;

    if (
      isNonEmptyString(fromEnv) &&
      isValidLinkedInQueryId(fromEnv, 'messengerConversations.')
    ) {
      return fromEnv.trim();
    }

    return LINKEDIN_MESSENGER_CONVERSATIONS_QUERY_ID;
  }

  private resolveMessagesQueryId(options?: LinkedInClientOptions): string {
    if (
      isNonEmptyString(options?.messagesQueryId) &&
      isValidLinkedInQueryId(options.messagesQueryId, 'messengerMessages.')
    ) {
      return options.messagesQueryId.trim();
    }

    const fromEnv = process.env.LINKEDIN_MESSENGER_MESSAGES_QUERY_ID;

    if (
      isNonEmptyString(fromEnv) &&
      isValidLinkedInQueryId(fromEnv, 'messengerMessages.')
    ) {
      return fromEnv.trim();
    }

    return LINKEDIN_MESSENGER_MESSAGES_QUERY_ID;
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
      const candidates = [
        ...(Array.isArray(data.elements) ? data.elements : []),
        ...(Array.isArray(data.included) ? data.included : []),
      ].filter(
        (item): item is Record<string, unknown> =>
          isPlainObject(item) &&
          typeof item.entityUrn === 'string' &&
          (item.entityUrn.startsWith('urn:li:fsd_profile:') ||
            item.entityUrn.startsWith('urn:li:fs_miniProfile:')),
      );

      const normalizedVanity = vanitySlug.trim().toLowerCase();
      const matched =
        candidates.find(
          (item) =>
            typeof item.publicIdentifier === 'string' &&
            item.publicIdentifier.trim().toLowerCase() === normalizedVanity,
        ) ?? candidates[0];

      if (isDefined(matched) && typeof matched.entityUrn === 'string') {
        const firstName =
          typeof matched.firstName === 'string' ? matched.firstName : '';
        const lastName =
          typeof matched.lastName === 'string' ? matched.lastName : '';
        const fullName = `${firstName} ${lastName}`.trim() || vanitySlug;

        return { profileUrn: matched.entityUrn, fullName };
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
    const hasCallerOriginToken = isNonEmptyString(options?.originToken);
    const originToken = hasCallerOriginToken
      ? options.originToken!.trim()
      : randomUUID();
    const data = await this.request<unknown>({
      method: 'POST',
      path: '/voyagerMessagingDashMessengerMessages?action=createMessage',
      credentials,
      options,
      body: {
        dedupeByClientGeneratedToken: hasCallerOriginToken,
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

    const parsed = parseVoyagerCreateMessageResponse(
      data,
      mailboxUrn,
      originToken,
    );

    if (parsed.usedFallbackExternalId) {
      this.logger.warn(
        `LinkedIn createMessage reply response missing externalId; using fallback ${parsed.externalId}`,
      );
    }

    return {
      externalId: parsed.externalId,
      sentAt: new Date(parsed.createdAtMs).toISOString(),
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
    const hasCallerOriginToken = isNonEmptyString(options?.originToken);
    const originToken = hasCallerOriginToken
      ? options.originToken!.trim()
      : randomUUID();
    const data = await this.request<unknown>({
      method: 'POST',
      path: '/voyagerMessagingDashMessengerMessages?action=createMessage',
      credentials,
      options,
      body: {
        dedupeByClientGeneratedToken: hasCallerOriginToken,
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

    const parsed = parseVoyagerCreateMessageResponse(
      data,
      mailboxUrn,
      originToken,
    );

    if (parsed.usedFallbackConversationUrn || parsed.usedFallbackExternalId) {
      this.logger.warn(
        `LinkedIn createMessage response missing canonical URNs (conversationFallback=${parsed.usedFallbackConversationUrn}, externalIdFallback=${parsed.usedFallbackExternalId})`,
      );
    }

    return {
      conversationUrn: parsed.conversationUrn,
      externalId: parsed.externalId,
      sentAt: new Date(parsed.createdAtMs).toISOString(),
    };
  }

  async sendConnectionRequest(
    credentials: LinkedInCredentials,
    recipientProfileUrn: string,
    note?: string | null,
    options?: LinkedInClientOptions,
  ): Promise<{ invitationUrn: string | null }> {
    const trimmedNote = note?.trim() ?? '';

    if (trimmedNote.length > LINKEDIN_CONNECTION_NOTE_MAX_LENGTH) {
      throw new LinkedInChannelException(
        `Connection note exceeds LinkedIn's ${LINKEDIN_CONNECTION_NOTE_MAX_LENGTH}-character limit`,
        LinkedInChannelExceptionCode.INVALID_INPUT,
        {
          userFriendlyMessage: msg`LinkedIn connection notes must be ${LINKEDIN_CONNECTION_NOTE_MAX_LENGTH} characters or fewer.`,
        },
      );
    }

    const memberProfileUrn = toLinkedInMailboxUrn(recipientProfileUrn);

    const data = await this.request<unknown>({
      method: 'POST',
      path: '/voyagerRelationshipsDashMemberRelationships?action=verifyQuotaAndCreateV2&decorationId=com.linkedin.voyager.dash.deco.relationships.InvitationCreationResultWithInvitee-2',
      credentials,
      options,
      body: {
        invitee: {
          inviteeUnion: {
            memberProfile: memberProfileUrn,
          },
        },
        ...(isNonEmptyString(trimmedNote)
          ? { customMessage: trimmedNote }
          : {}),
      },
    });

    const root = isPlainObject(data) ? data : null;
    const nestedData =
      isDefined(root) && isPlainObject(root.data) ? root.data : null;
    const value =
      isDefined(nestedData) && isPlainObject(nestedData.value)
        ? nestedData.value
        : isDefined(root) && isPlainObject(root.value)
          ? root.value
          : null;
    const invitationUrn =
      isDefined(value) && typeof value.invitationUrn === 'string'
        ? value.invitationUrn
        : null;

    return { invitationUrn };
  }

  async fetchRecentConnections(
    credentials: LinkedInCredentials,
    count = 40,
    options?: LinkedInClientOptions,
  ): Promise<
    Array<{ publicIdentifier: string | null; memberUrn: string | null }>
  > {
    const data = await this.request<unknown>({
      method: 'GET',
      path: `/voyagerRelationshipsDashConnections?decorationId=com.linkedin.voyager.dash.deco.web.mynetwork.ConnectionListWithProfile-16&count=${count}&q=search&sortType=RECENTLY_ADDED&start=0`,
      credentials,
      options,
    });

    const root = isPlainObject(data) ? data : null;
    const included =
      isDefined(root) && Array.isArray(root.included) ? root.included : [];

    const results: Array<{
      publicIdentifier: string | null;
      memberUrn: string | null;
    }> = [];

    for (const item of included) {
      if (!isPlainObject(item)) {
        continue;
      }

      const publicIdentifier =
        typeof item.publicIdentifier === 'string' && item.publicIdentifier
          ? item.publicIdentifier.toLowerCase()
          : null;
      const entityUrn =
        typeof item.entityUrn === 'string' && item.entityUrn
          ? item.entityUrn
          : null;

      if (isDefined(publicIdentifier) || isDefined(entityUrn)) {
        results.push({
          publicIdentifier,
          memberUrn: entityUrn,
        });
      }
    }

    return results;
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
    const extraCookiePairs = isDefined(credentials.extraCookies)
      ? Object.entries(credentials.extraCookies)
          .filter(
            ([name, value]) =>
              name !== 'li_at' &&
              name !== 'JSESSIONID' &&
              isNonEmptyString(name) &&
              isNonEmptyString(value),
          )
          .map(([name, value]) => `${name}=${value}`)
      : [];
    const cookieHeader = [
      `li_at=${credentials.liAt.trim()}`,
      `JSESSIONID="${csrfToken}"`,
      ...extraCookiePairs,
    ].join('; ');

    const config: AxiosRequestConfig = {
      method,
      url: `${LINKEDIN_VOYAGER_BASE_URL}${path}`,
      timeout: LINKEDIN_REQUEST_TIMEOUT_MS,
      maxRedirects: 0,
      validateStatus: (status) => status >= 200 && status < 300,
      headers: {
        Accept: acceptHeader,
        'Accept-Language': 'en-US,en;q=0.9',
        ...(isDefined(body) ? { 'Content-Type': 'application/json' } : {}),
        Cookie: cookieHeader,
        'csrf-token': csrfToken,
        Referer: 'https://www.linkedin.com/messaging/',
        'User-Agent': userAgent,
        ...(isNonEmptyString(options?.secChUa)
          ? {
              'sec-ch-ua': options.secChUa.trim(),
              'sec-ch-ua-mobile': '?0',
            }
          : {}),
        ...(isNonEmptyString(options?.secChUaPlatform)
          ? { 'sec-ch-ua-platform': options.secChUaPlatform.trim() }
          : {}),
        'x-li-lang': 'en_US',
        'x-restli-protocol-version': '2.0.0',
      },
      ...(isDefined(body) ? { data: body } : {}),
    };

    if (isNonEmptyString(options?.proxyUrl)) {
      try {
        config.httpsAgent = this.getOrCreateProxyAgent(options.proxyUrl);
        config.proxy = false;
      } catch (error) {
        if (error instanceof LinkedInChannelException) {
          throw error;
        }

        throw new LinkedInChannelException(
          'Invalid proxy URL',
          LinkedInChannelExceptionCode.PROXY_ERROR,
        );
      }
    }

    try {
      const response = await axios.request<TResponse>(config);

      return response.data;
    } catch (error) {
      throw this.mapAxiosError(
        error,
        isNonEmptyString(options?.proxyUrl),
        path,
      );
    }
  }

  private mapAxiosError(
    error: unknown,
    hasProxy: boolean,
    requestPath: string,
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
      const locationHeader = String(locationValue ?? '').toLowerCase();

      if (
        status === 999 ||
        LOGIN_REDIRECT_PREFIXES.some((prefix) =>
          locationHeader.includes(prefix),
        )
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

      if (status === 401) {
        return new LinkedInChannelException(
          'LinkedIn rejected session cookies with HTTP 401',
          LinkedInChannelExceptionCode.INVALID_COOKIES,
          { shouldTripCircuitBreaker: true },
        );
      }

      if (status === 403) {
        const bodyText = JSON.stringify(error.response?.data ?? '');
        const isSessionFailure =
          requestPath === '/me' ||
          AUTH_403_BODY_PATTERN.test(bodyText) ||
          bodyText === '""';

        if (isSessionFailure) {
          return new LinkedInChannelException(
            'LinkedIn rejected session cookies with HTTP 403',
            LinkedInChannelExceptionCode.INVALID_COOKIES,
            { shouldTripCircuitBreaker: true },
          );
        }

        return new LinkedInChannelException(
          'LinkedIn rejected this action with HTTP 403',
          LinkedInChannelExceptionCode.API_ERROR,
          {
            shouldTripCircuitBreaker: false,
            userFriendlyMessage: msg`LinkedIn rejected this action for this recipient or profile.`,
          },
        );
      }

      if (status === 429) {
        return new LinkedInChannelException(
          'LinkedIn returned HTTP 429 rate limit',
          LinkedInChannelExceptionCode.RATE_LIMITED,
          { shouldTripCircuitBreaker: false },
        );
      }

      if (status === 400) {
        const bodyText = JSON.stringify(error.response?.data ?? '');

        if (
          bodyText.includes('CANT_RESEND_YET') ||
          bodyText.includes('INVITATION_ALREADY_EXISTS')
        ) {
          return new LinkedInChannelException(
            'A LinkedIn connection request is already pending for this profile',
            LinkedInChannelExceptionCode.INVALID_INPUT,
            {
              userFriendlyMessage: msg`A LinkedIn connection request is already pending for this contact.`,
            },
          );
        }

        if (bodyText.includes('ALREADY_CONNECTED')) {
          return new LinkedInChannelException(
            'Already connected with this LinkedIn profile',
            LinkedInChannelExceptionCode.INVALID_INPUT,
            {
              userFriendlyMessage: msg`You are already connected with this contact on LinkedIn.`,
            },
          );
        }
      }

      if (hasProxy && !isDefined(status)) {
        this.logger.warn(`LinkedIn proxy request failed: ${error.message}`);

        return new LinkedInChannelException(
          'LinkedIn proxy connection failed',
          LinkedInChannelExceptionCode.PROXY_ERROR,
          {
            userFriendlyMessage: msg`Could not connect through the configured LinkedIn proxy.`,
          },
        );
      }

      return new LinkedInChannelException(
        `LinkedIn Voyager request failed (${status ?? error.code ?? 'network'})`,
        LinkedInChannelExceptionCode.API_ERROR,
      );
    }

    return new LinkedInChannelException(
      error instanceof Error ? error.message : String(error),
      LinkedInChannelExceptionCode.API_ERROR,
    );
  }
}
