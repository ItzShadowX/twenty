import * as dns from 'node:dns/promises';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';

import { getIsBlockedIp } from 'src/engine/core-modules/secure-http-client/utils/get-is-blocked-ip.util';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';

const LINKEDIN_QUERY_ID_PATTERN =
  /^messenger(?:Conversations|Messages)\.[a-zA-Z0-9_-]{4,128}$/;

export const safeDecodeURIComponent = (value: string): string | null => {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
};

export const isValidLinkedInQueryId = (
  queryId: string,
  expectedPrefix: 'messengerConversations.' | 'messengerMessages.',
): boolean => {
  const trimmed = queryId.trim();

  return (
    trimmed.startsWith(expectedPrefix) &&
    LINKEDIN_QUERY_ID_PATTERN.test(trimmed)
  );
};

const isBlockedProxyHostnameLiteral = (hostname: string): boolean => {
  const normalized = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');

  if (
    !isNonEmptyString(normalized) ||
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal')
  ) {
    return true;
  }

  const isBlockedIp = getIsBlockedIp(normalized, []);

  try {
    return isBlockedIp(normalized);
  } catch {
    return false;
  }
};

export const parseAndValidateProxyUrlSync = (rawProxyUrl: string): URL => {
  const trimmed = rawProxyUrl.trim();
  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    throw new LinkedInChannelException(
      'Invalid proxy URL format',
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Invalid proxy URL. Use http:// or https:// followed by a valid host.`,
      },
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new LinkedInChannelException(
      'Only http:// and https:// proxy URLs are supported',
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Proxy URL must start with http:// or https://.`,
      },
    );
  }

  if (!isNonEmptyString(parsed.hostname)) {
    throw new LinkedInChannelException(
      'Proxy URL is missing a hostname',
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Proxy URL must include a valid hostname.`,
      },
    );
  }

  if (isNonEmptyString(parsed.port)) {
    const portNum = Number(parsed.port);

    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      throw new LinkedInChannelException(
        'Proxy URL has an invalid port',
        LinkedInChannelExceptionCode.PROXY_ERROR,
        {
          userFriendlyMessage: msg`Proxy port must be between 1 and 65535.`,
        },
      );
    }
  }

  if (isBlockedProxyHostnameLiteral(parsed.hostname)) {
    throw new LinkedInChannelException(
      'Proxy host points to a restricted internal network address',
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Proxy host cannot point to a private, loopback, or internal network address.`,
      },
    );
  }

  return parsed;
};

export const validateProxyUrlSsrfOrThrow = async (
  rawProxyUrl: string,
  dnsLookup: typeof dns.lookup = dns.lookup,
): Promise<{ proxyUrl: URL; resolvedAddress: string }> => {
  const parsed = parseAndValidateProxyUrlSync(rawProxyUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  const isBlockedIp = getIsBlockedIp(hostname, []);

  let records: { address: string; family: number }[];

  try {
    records = await dnsLookup(hostname, { all: true });
  } catch {
    throw new LinkedInChannelException(
      'Could not resolve proxy hostname',
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Could not resolve the proxy hostname. Check the proxy address and try again.`,
      },
    );
  }

  if (records.length === 0) {
    throw new LinkedInChannelException(
      'Proxy hostname returned no DNS records',
      LinkedInChannelExceptionCode.PROXY_ERROR,
      {
        userFriendlyMessage: msg`Could not resolve the proxy hostname. Check the proxy address and try again.`,
      },
    );
  }

  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new LinkedInChannelException(
        'Proxy hostname resolved to a restricted internal IP address',
        LinkedInChannelExceptionCode.PROXY_ERROR,
        {
          userFriendlyMessage: msg`Proxy host cannot resolve to a private, loopback, or internal IP address.`,
        },
      );
    }
  }

  return { proxyUrl: parsed, resolvedAddress: records[0].address };
};
