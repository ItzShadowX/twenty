import { isNonEmptyString } from '@sniptt/guards';

import { type KeyPage, type KeyPageType } from 'src/types/firecrawl.types';
import { findLatestWebScrape } from 'src/utils/crm-client';
import { firecrawlMap, firecrawlScrape } from 'src/utils/firecrawl-client';
import { normalizeMapLinks } from 'src/utils/format-helpers';
import { findKeyPages, mergeKeyPages } from 'src/utils/key-pages';

const ESSENTIAL_TYPES: KeyPageType[] = ['PRICING', 'ABOUT', 'CAREERS'];

export const discoverKeyPagesFromMap = async ({
  siteUrl,
  existing,
  timeoutMs,
}: {
  siteUrl: string;
  existing: KeyPage[];
  timeoutMs: number;
}): Promise<KeyPage[]> => {
  const known = new Set(existing.map((page) => page.type));

  if (ESSENTIAL_TYPES.every((type) => known.has(type)) || timeoutMs < 3_000) {
    return existing;
  }

  const mapResponse = await firecrawlMap({
    url: siteUrl,
    search:
      'pricing about careers jobs team leadership contact blog news changelog',
    limit: 100,
    timeoutMs,
  }).catch(() => null);

  const mapped = normalizeMapLinks(mapResponse?.links).map((item) => item.url);

  return mergeKeyPages(existing, findKeyPages(mapped, siteUrl));
};

export const readStoredKeyPages = async (
  companyId: string,
): Promise<KeyPage[]> => {
  const enrichment = await findLatestWebScrape(companyId, 'ENRICH').catch(
    () => null,
  );

  if (!isNonEmptyString(enrichment?.metadataJson)) {
    return [];
  }

  try {
    const metadata = JSON.parse(enrichment.metadataJson) as {
      keyPages?: KeyPage[];
    };

    return Array.isArray(metadata.keyPages)
      ? metadata.keyPages.filter(
          (page) => isNonEmptyString(page?.url) && isNonEmptyString(page?.type),
        )
      : [];
  } catch {
    return [];
  }
};

// Uses what enrichment already found, and reads the site only when nothing is stored.
export const resolveKeyPages = async ({
  companyId,
  siteUrl,
  timeoutMs,
}: {
  companyId: string;
  siteUrl: string;
  timeoutMs: number;
}): Promise<KeyPage[]> => {
  const stored = await readStoredKeyPages(companyId);

  if (stored.length > 0) {
    return stored;
  }

  const homepage = await firecrawlScrape({
    url: siteUrl,
    includeLinks: true,
    onlyMainContent: false,
    timeoutMs: Math.min(timeoutMs, 30_000),
  }).catch(() => null);

  const fromLinks = findKeyPages(homepage?.data?.links ?? [], siteUrl);

  return discoverKeyPagesFromMap({
    siteUrl,
    existing: fromLinks,
    timeoutMs: Math.min(timeoutMs, 15_000),
  });
};
