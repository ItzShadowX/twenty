import {
  type KeyPage,
  type KeyPageType,
  type TrackedPageType,
} from 'src/types/firecrawl.types';
import { normalizeTargetUrl } from 'src/utils/firecrawl-client';

const KEY_PAGE_PATTERNS: { type: KeyPageType; pattern: RegExp }[] = [
  { type: 'PRICING', pattern: /\/(pricing|plans|prices|price)(\/|$|\?|#|\.)/i },
  {
    type: 'CAREERS',
    pattern:
      /\/(careers?|jobs|join-us|join|work-with-us|hiring|open-positions)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'CHANGELOG',
    pattern:
      /\/(changelog|release-notes|releases|whats-new|what-s-new|product-updates)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'NEWS',
    pattern: /\/(news|press|newsroom|media|press-releases)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'BLOG',
    pattern: /\/(blog|insights|articles|resources\/blog)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'TEAM',
    pattern:
      /\/(team|our-team|leadership|management|founders|people|about-us\/team|about\/team|company\/team)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'ABOUT',
    pattern: /\/(about|about-us|company|who-we-are|our-story)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'CONTACT',
    pattern: /\/(contact|contact-us|get-in-touch)(\/|$|\?|#|\.)/i,
  },
  {
    type: 'PRODUCT',
    pattern: /\/(product|products|features|platform|solutions)(\/|$|\?|#|\.)/i,
  },
];

const APPLICANT_TRACKING_HOSTS =
  /(^|\.)(lever\.co|greenhouse\.io|ashbyhq\.com|workable\.com|recruitee\.com|bamboohr\.com|personio\.(de|com)|teamtailor\.com|smartrecruiters\.com|breezy\.hr|jobvite\.com|workdayjobs\.com|myworkdayjobs\.com|welcometothejungle\.com)$/i;

const NON_CONTENT_EXTENSIONS =
  /\.(pdf|png|jpe?g|gif|svg|webp|avif|ico|zip|mp4|mov|webm|mp3|xml|json|css|js|mjs|map|woff2?|ttf|otf|eot)(\?|$)/i;

const ASSET_PATHS =
  /\/(_next|static|assets|wp-content|wp-includes|cdn-cgi|fonts?)\//i;

export const getSiteHost = (url: string): string | null => {
  try {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(url)
      ? url
      : `https://${url}`;

    return new URL(withProtocol).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
};

const isSameSite = (host: string, siteHost: string): boolean =>
  host === siteHost ||
  host.endsWith(`.${siteHost}`) ||
  siteHost.endsWith(`.${host}`);

export const isEmailOnSite = (email: string, siteUrl: string): boolean => {
  const emailHost = email.split('@')[1]?.toLowerCase();
  const siteHost = getSiteHost(siteUrl);

  return Boolean(emailHost && siteHost && isSameSite(emailHost, siteHost));
};

const pathDepth = (url: string): number => {
  try {
    return new URL(url).pathname.split('/').filter(Boolean).length;
  } catch {
    return 99;
  }
};

const stripTracking = (url: string): string => {
  try {
    const parsed = new URL(url);

    parsed.hash = '';

    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_|ref$|source$|gclid$|fbclid$)/i.test(key)) {
        parsed.searchParams.delete(key);
      }
    }

    return parsed.toString();
  } catch {
    return url;
  }
};

// Patterns only look at the path so hosts like people.ai are not classified by their name.
const getPathAndQuery = (url: string): string | null => {
  try {
    const parsed = new URL(url);

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
};

export const classifyKeyPageUrl = (
  url: string,
  siteHost: string,
): KeyPageType | null => {
  const host = getSiteHost(url);
  const location = getPathAndQuery(url);

  if (
    !host ||
    location === null ||
    NON_CONTENT_EXTENSIONS.test(location) ||
    ASSET_PATHS.test(location)
  ) {
    return null;
  }

  if (APPLICANT_TRACKING_HOSTS.test(host)) {
    return 'CAREERS';
  }

  if (!isSameSite(host, siteHost)) {
    return null;
  }

  if (/^(careers|jobs)\./i.test(host)) {
    return 'CAREERS';
  }

  if (/^blog\./i.test(host)) {
    return 'BLOG';
  }

  for (const { type, pattern } of KEY_PAGE_PATTERNS) {
    if (pattern.test(location)) {
      return type;
    }
  }

  return null;
};

// Keeps the shallowest URL per type: /pricing beats /pricing/enterprise.
export const findKeyPages = (urls: string[], siteUrl: string): KeyPage[] => {
  const siteHost = getSiteHost(siteUrl);

  if (!siteHost) {
    return [];
  }

  const best = new Map<KeyPageType, string>();

  for (const rawUrl of urls) {
    if (typeof rawUrl !== 'string' || !/^https?:\/\//i.test(rawUrl)) {
      continue;
    }

    const url = stripTracking(rawUrl);
    const type = classifyKeyPageUrl(url, siteHost);

    if (!type) {
      continue;
    }

    const current = best.get(type);

    if (
      !current ||
      pathDepth(url) < pathDepth(current) ||
      (pathDepth(url) === pathDepth(current) && url.length < current.length)
    ) {
      best.set(type, url);
    }
  }

  return [...best.entries()].map(([type, url]) => ({ type, url }));
};

export const mergeKeyPages = (...lists: KeyPage[][]): KeyPage[] => {
  const merged = new Map<KeyPageType, string>();

  for (const list of lists) {
    for (const page of list) {
      if (!merged.has(page.type)) {
        merged.set(page.type, page.url);
      }
    }
  }

  return [...merged.entries()].map(([type, url]) => ({ type, url }));
};

export const TRACKABLE_PAGE_TYPES: TrackedPageType[] = [
  'PRICING',
  'CAREERS',
  'NEWS',
  'BLOG',
  'CHANGELOG',
];

export const guessTrackedPageType = (
  url: string,
  siteUrl?: string,
): TrackedPageType => {
  const siteHost = getSiteHost(siteUrl ?? url) ?? '';
  const type = classifyKeyPageUrl(url, siteHost);

  if (!type) {
    try {
      return new URL(url).pathname.replace(/\/+$/, '') === ''
        ? 'HOMEPAGE'
        : 'OTHER';
    } catch {
      return 'OTHER';
    }
  }

  return type === 'ABOUT' || type === 'CONTACT' ? 'OTHER' : type;
};

export const TRACKED_PAGE_TYPE_LABELS: Record<TrackedPageType, string> = {
  HOMEPAGE: 'Homepage',
  PRICING: 'Pricing',
  CAREERS: 'Careers',
  BLOG: 'Blog',
  NEWS: 'Newsroom',
  CHANGELOG: 'Changelog',
  PRODUCT: 'Product',
  TEAM: 'Team',
  OTHER: 'Page',
};

// One rule for matching tracked pages to scrape results and to each other.
export const comparableUrl = (url: string): string => {
  try {
    const parsed = new URL(normalizeTargetUrl(url));

    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}${parsed.search}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
};
