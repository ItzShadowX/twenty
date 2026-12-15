import { isNonEmptyString } from '@sniptt/guards';

const PRIVATE_HOSTNAME_PATTERN = /(^|\.)(localhost|local|internal)$/i;
const IPV4_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;
const PRIVATE_IPV4_PATTERN =
  /^(0|10|127)\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\.|^192\.168\./;

const isPrivateHostname = (hostname: string) =>
  PRIVATE_HOSTNAME_PATTERN.test(hostname) ||
  (IPV4_PATTERN.test(hostname) && PRIVATE_IPV4_PATTERN.test(hostname));

// Returns a public http(s) URL for a website, or null when the value cannot be audited.
export const toWebsiteUrl = (
  rawValue: string | null | undefined,
): string | null => {
  const trimmed = rawValue?.trim();

  if (!isNonEmptyString(trimmed)) {
    return null;
  }

  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const url = new URL(withProtocol);

    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname.includes('.') ||
      isPrivateHostname(url.hostname)
    ) {
      return null;
    }

    url.hash = '';

    return url.toString();
  } catch {
    return null;
  }
};
