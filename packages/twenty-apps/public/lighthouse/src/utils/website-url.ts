import { isNonEmptyString } from '@sniptt/guards';

const PRIVATE_HOST_PATTERN =
  /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$|\[?f[cd][0-9a-f]{2}:)/i;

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
      PRIVATE_HOST_PATTERN.test(url.hostname)
    ) {
      return null;
    }

    url.hash = '';

    return url.toString();
  } catch {
    return null;
  }
};
