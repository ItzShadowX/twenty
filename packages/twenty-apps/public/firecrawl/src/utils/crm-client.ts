import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';

import {
  type FirecrawlJobStatus,
  type FirecrawlOperation,
} from 'src/types/firecrawl.types';

// When Twenty runs behind an IP-restricted reverse proxy, logic functions
// executing inside the server/worker containers can receive 403 on hairpin
// calls to SERVER_URL. Fall back to the internal Compose service URL.
const INTERNAL_TWENTY_BASE_URL = 'http://server:3000';

const withInternalFallback = async <TResult>(
  run: (client: RestApiClient) => Promise<TResult>,
): Promise<TResult> => {
  try {
    return await run(new RestApiClient());
  } catch (error) {
    const isProxyBlocked =
      (error instanceof RestApiClientError && error.status === 403) ||
      (error instanceof Error && /\b403\b/.test(error.message));

    if (!isProxyBlocked) {
      throw error;
    }

    return run(new RestApiClient({ baseUrl: INTERNAL_TWENTY_BASE_URL }));
  }
};

export type TwentyCompanyRecord = {
  id: string;
  name?: string | null;
  domainName?: {
    primaryLinkUrl?: string | null;
    primaryLinkLabel?: string | null;
  } | null;
  linkedinLink?: {
    primaryLinkUrl?: string | null;
    primaryLinkLabel?: string | null;
  } | null;
  xLink?: {
    primaryLinkUrl?: string | null;
    primaryLinkLabel?: string | null;
  } | null;
  firecrawlSummary?: string | null;
  firecrawlLastScrapedAt?: string | null;
};

export type CreateWebScrapeInput = {
  name: string;
  url: string;
  operation: FirecrawlOperation;
  status: FirecrawlJobStatus;
  summary?: string;
  markdown?: string;
  discoveredLinks?: string;
  pageCount?: number;
  httpStatusCode?: number;
  externalJobId?: string;
  metadataJson?: string;
  errorMessage?: string;
  scrapedAt?: string;
  companyId?: string;
  personId?: string;
};

export type WebScrapeRecord = CreateWebScrapeInput & {
  id: string;
  createdAt?: string;
};

const extractSingleRecord = <TRecord>(
  response: unknown,
  keys: string[],
): TRecord | null => {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const envelope = response as Record<string, unknown>;
  const data =
    envelope.data && typeof envelope.data === 'object'
      ? (envelope.data as Record<string, unknown>)
      : envelope;

  for (const key of keys) {
    const candidate = data[key];

    if (candidate && typeof candidate === 'object') {
      return candidate as TRecord;
    }
  }

  if ('id' in data && typeof data.id === 'string') {
    return data as TRecord;
  }

  return null;
};

export const getCompanyById = async (
  companyId: string,
): Promise<TwentyCompanyRecord | null> => {
  const response = await withInternalFallback((client) =>
    client.get<unknown>(`/rest/companies/${encodeURIComponent(companyId)}`),
  );

  return extractSingleRecord<TwentyCompanyRecord>(response, ['company']);
};

export const updateCompanyFirecrawlFields = async (
  companyId: string,
  payload: {
    firecrawlSummary?: string;
    firecrawlLastScrapedAt?: string;
    linkedinLink?: { primaryLinkUrl: string; primaryLinkLabel: string };
    xLink?: { primaryLinkUrl: string; primaryLinkLabel: string };
  },
): Promise<void> => {
  await withInternalFallback((client) =>
    client.patch(`/rest/companies/${encodeURIComponent(companyId)}`, payload),
  );
};

export const createWebScrapeRecord = async (
  input: CreateWebScrapeInput,
): Promise<string | undefined> => {
  const payload: Record<string, unknown> = {
    name: input.name,
    url: input.url,
    operation: input.operation,
    status: input.status,
    summary: input.summary ?? '',
    markdown: input.markdown ?? '',
    discoveredLinks: input.discoveredLinks ?? '',
    pageCount: input.pageCount ?? 0,
    scrapedAt: input.scrapedAt ?? new Date().toISOString(),
  };

  if (typeof input.httpStatusCode === 'number') {
    payload.httpStatusCode = input.httpStatusCode;
  }

  if (input.externalJobId) {
    payload.externalJobId = input.externalJobId;
  }

  if (input.metadataJson) {
    payload.metadataJson = input.metadataJson;
  }

  if (input.errorMessage) {
    payload.errorMessage = input.errorMessage;
  }

  if (input.companyId) {
    payload.companyId = input.companyId;
  }

  if (input.personId) {
    payload.personId = input.personId;
  }

  const response = await withInternalFallback((client) =>
    client.post<unknown>('/rest/webScrapes', payload),
  );
  const created = extractSingleRecord<{ id: string }>(response, [
    'createWebScrape',
    'webScrape',
  ]);

  return created?.id;
};

export const updateWebScrapeRecord = async (
  webScrapeId: string,
  patch: Partial<CreateWebScrapeInput>,
): Promise<void> => {
  await withInternalFallback((client) =>
    client.patch(`/rest/webScrapes/${encodeURIComponent(webScrapeId)}`, patch),
  );
};
