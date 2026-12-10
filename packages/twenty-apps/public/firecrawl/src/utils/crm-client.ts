import { isNonEmptyString, isString } from '@sniptt/guards';
import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  type CheckFrequency,
  type FirecrawlJobStatus,
  type FirecrawlOperation,
  type TrackedPageType,
  type WebSignalImportance,
  type WebSignalType,
} from 'src/types/firecrawl.types';

type LinksValue = {
  primaryLinkUrl?: string | null;
  primaryLinkLabel?: string | null;
} | null;

export type TwentyCompanyRecord = {
  id: string;
  name?: string | null;
  domainName?: LinksValue;
  linkedinLink?: LinksValue;
  xLink?: LinksValue;
  employees?: number | null;
  address?: {
    addressCity?: string | null;
    addressCountry?: string | null;
  } | null;
  accountOwnerId?: string | null;
  firecrawlSummary?: string | null;
  firecrawlLastScrapedAt?: string | null;
  firecrawlIndustry?: string | null;
  firecrawlEnrichmentStatus?: string | null;
  firecrawlProducts?: string | null;
  firecrawlTargetCustomers?: string | null;
  firecrawlOpenRoles?: number | null;
  firecrawlContactEmails?: string | null;
};

export type TwentyPersonRecord = {
  id: string;
  name?: { firstName?: string | null; lastName?: string | null } | null;
  jobTitle?: string | null;
  emails?: { primaryEmail?: string | null } | null;
  linkedinLink?: LinksValue;
  companyId?: string | null;
};

export type TrackedPageRecord = {
  id: string;
  name?: string | null;
  url?: string | null;
  pageType?: TrackedPageType | null;
  isActive?: boolean | null;
  checkFrequency?: CheckFrequency | null;
  checkStatus?: string | null;
  nextCheckAt?: string | null;
  lastCheckedAt?: string | null;
  lastChangedAt?: string | null;
  lastChangeSummary?: string | null;
  changeCount?: number | null;
  contentHash?: string | null;
  snapshot?: string | null;
  lastError?: string | null;
  companyId?: string | null;
};

export type WebSignalRecord = {
  id: string;
  name?: string | null;
  signalType?: WebSignalType | null;
  importance?: WebSignalImportance | null;
  summary?: string | null;
  sourceUrl?: string | null;
  detectedAt?: string | null;
  companyId?: string | null;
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

const MAX_PAGE_SIZE = 200;

// Scraped pages can carry NUL bytes, which Postgres text columns reject.
const stripNullCharacters = (value: unknown): unknown => {
  if (isString(value)) {
    return value.replace(/\u0000/g, '');
  }

  if (Array.isArray(value)) {
    return value.map(stripNullCharacters);
  }

  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        stripNullCharacters(item),
      ]),
    );
  }

  return value;
};

const restClient = () => {
  const client = new RestApiClient();

  return {
    get: <TResponse>(
      path: string,
      options?: Parameters<RestApiClient['get']>[1],
    ) => client.get<TResponse>(path, options),
    post: <TResponse>(path: string, body?: unknown) =>
      client.post<TResponse>(path, stripNullCharacters(body)),
    patch: <TResponse>(path: string, body?: unknown) =>
      client.patch<TResponse>(path, stripNullCharacters(body)),
  };
};

const unwrapData = (response: unknown): Record<string, unknown> | null => {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const envelope = response as Record<string, unknown>;

  return envelope.data && typeof envelope.data === 'object'
    ? (envelope.data as Record<string, unknown>)
    : envelope;
};

const extractSingleRecord = <TRecord>(
  response: unknown,
  keys: string[],
): TRecord | null => {
  const data = unwrapData(response);

  if (!data) {
    return null;
  }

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

const extractRecordList = <TRecord>(
  response: unknown,
  pluralName: string,
): TRecord[] => {
  const data = unwrapData(response);
  const list = data?.[pluralName];

  return Array.isArray(list) ? (list as TRecord[]) : [];
};

const extractEndCursor = (response: unknown): string | null => {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const pageInfo = (response as { pageInfo?: unknown }).pageInfo as
    | { hasNextPage?: boolean; endCursor?: string | null }
    | undefined;

  return pageInfo?.hasNextPage && isNonEmptyString(pageInfo.endCursor)
    ? pageInfo.endCursor
    : null;
};

export const quoteFilterValue = (value: string): string =>
  `"${value.replace(/"/g, '\\"')}"`;

export const listRecords = async <TRecord>(
  pluralName: string,
  options: {
    filter?: string;
    orderBy?: string;
    maxRecords?: number;
  } = {},
): Promise<TRecord[]> => {
  const maxRecords = options.maxRecords ?? MAX_PAGE_SIZE;
  const records: TRecord[] = [];
  let cursor: string | null = null;

  do {
    const response: unknown = await restClient().get<unknown>(
      `/rest/${pluralName}`,
      {
        query: {
          filter: options.filter,
          order_by: options.orderBy,
          limit: Math.min(MAX_PAGE_SIZE, maxRecords - records.length),
          starting_after: cursor ?? undefined,
        },
      },
    );

    records.push(...extractRecordList<TRecord>(response, pluralName));
    cursor = extractEndCursor(response);
  } while (cursor && records.length < maxRecords);

  return records.slice(0, maxRecords);
};

export const getCompanyById = async (
  companyId: string,
): Promise<TwentyCompanyRecord | null> => {
  const response = await restClient().get<unknown>(
    `/rest/companies/${encodeURIComponent(companyId)}`,
  );

  return extractSingleRecord<TwentyCompanyRecord>(response, ['company']);
};

export const updateCompany = async (
  companyId: string,
  patch: Record<string, unknown>,
): Promise<void> => {
  await restClient().patch(
    `/rest/companies/${encodeURIComponent(companyId)}`,
    patch,
  );
};

export const updateCompanyFirecrawlFields = updateCompany;

export const createCompany = async (
  payload: Record<string, unknown>,
): Promise<string | undefined> => {
  const response = await restClient().post<unknown>('/rest/companies', payload);

  return extractSingleRecord<{ id: string }>(response, [
    'createCompany',
    'company',
  ])?.id;
};

const extractHost = (url: string): string | null => {
  try {
    const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(url)
      ? url
      : `https://${url}`;

    return new URL(withProtocol).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
};

export const findCompaniesByHosts = async (
  hosts: string[],
): Promise<Map<string, TwentyCompanyRecord>> => {
  const uniqueHosts = [...new Set(hosts.map((host) => host.toLowerCase()))];
  const found = new Map<string, TwentyCompanyRecord>();

  for (let index = 0; index < uniqueHosts.length; index += 20) {
    const chunk = uniqueHosts.slice(index, index + 20);
    const filter = `or(${chunk
      .map(
        (host) =>
          `domainName.primaryLinkUrl[ilike]:${quoteFilterValue(`%${host}%`)}`,
      )
      .join(',')})`;
    const companies = await listRecords<TwentyCompanyRecord>('companies', {
      filter,
      maxRecords: 200,
    });

    for (const company of companies) {
      const host = company.domainName?.primaryLinkUrl
        ? extractHost(company.domainName.primaryLinkUrl)
        : null;

      if (host && chunk.includes(host)) {
        found.set(host, company);
      }
    }
  }

  return found;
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

  const response = await restClient().post<unknown>(
    '/rest/webScrapes',
    payload,
  );

  return extractSingleRecord<{ id: string }>(response, [
    'createWebScrape',
    'webScrape',
  ])?.id;
};

export const updateWebScrapeRecord = async (
  webScrapeId: string,
  patch: Partial<CreateWebScrapeInput>,
): Promise<void> => {
  await restClient().patch(
    `/rest/webScrapes/${encodeURIComponent(webScrapeId)}`,
    patch,
  );
};

export const findLatestWebScrape = async (
  companyId: string,
  operation: FirecrawlOperation,
): Promise<WebScrapeRecord | null> => {
  const [latest] = await listRecords<WebScrapeRecord>('webScrapes', {
    filter: `and(companyId[eq]:${quoteFilterValue(companyId)},operation[eq]:${quoteFilterValue(operation)})`,
    orderBy: 'scrapedAt[DescNullsLast]',
    maxRecords: 1,
  });

  return latest ?? null;
};

// One record per company and operation keeps repeated runs from piling up.
export const upsertCompanyWebScrape = async (
  input: CreateWebScrapeInput & { companyId: string },
): Promise<string | undefined> => {
  const existing = await findLatestWebScrape(input.companyId, input.operation);

  if (existing) {
    await updateWebScrapeRecord(existing.id, {
      ...input,
      errorMessage: input.errorMessage ?? '',
    });

    return existing.id;
  }

  return createWebScrapeRecord(input);
};

export const listPeopleByCompany = async (
  companyId: string,
): Promise<TwentyPersonRecord[]> =>
  listRecords<TwentyPersonRecord>('people', {
    filter: `companyId[eq]:${quoteFilterValue(companyId)}`,
    maxRecords: 1000,
  });

export const createPerson = async (
  payload: Record<string, unknown>,
): Promise<string | undefined> => {
  const response = await restClient().post<unknown>('/rest/people', payload);

  return extractSingleRecord<{ id: string }>(response, [
    'createPerson',
    'person',
  ])?.id;
};

export const updatePerson = async (
  personId: string,
  patch: Record<string, unknown>,
): Promise<void> => {
  await restClient().patch(
    `/rest/people/${encodeURIComponent(personId)}`,
    patch,
  );
};

export const listTrackedPagesByCompany = async (
  companyId: string,
): Promise<TrackedPageRecord[]> =>
  listRecords<TrackedPageRecord>('firecrawlTrackedPages', {
    filter: `companyId[eq]:${quoteFilterValue(companyId)}`,
    orderBy: 'createdAt[AscNullsLast]',
    maxRecords: 200,
  });

export const listDueTrackedPages = async (
  now: Date,
  maxRecords: number,
): Promise<TrackedPageRecord[]> =>
  listRecords<TrackedPageRecord>('firecrawlTrackedPages', {
    filter: `and(isActive[eq]:true,or(nextCheckAt[is]:NULL,nextCheckAt[lte]:${quoteFilterValue(now.toISOString())}))`,
    orderBy: 'nextCheckAt[AscNullsFirst]',
    maxRecords,
  });

export const listActiveTrackedPages = async (
  maxRecords: number,
): Promise<TrackedPageRecord[]> =>
  listRecords<TrackedPageRecord>('firecrawlTrackedPages', {
    filter: 'isActive[eq]:true',
    maxRecords,
  });

export const getTrackedPageById = async (
  trackedPageId: string,
): Promise<TrackedPageRecord | null> => {
  const response = await restClient().get<unknown>(
    `/rest/firecrawlTrackedPages/${encodeURIComponent(trackedPageId)}`,
  );

  return extractSingleRecord<TrackedPageRecord>(response, [
    'firecrawlTrackedPage',
  ]);
};

export const createTrackedPage = async (
  payload: Record<string, unknown>,
): Promise<string | undefined> => {
  const response = await restClient().post<unknown>(
    '/rest/firecrawlTrackedPages',
    payload,
  );

  return extractSingleRecord<{ id: string }>(response, [
    'createFirecrawlTrackedPage',
    'firecrawlTrackedPage',
  ])?.id;
};

export const updateTrackedPage = async (
  trackedPageId: string,
  patch: Record<string, unknown>,
): Promise<void> => {
  await restClient().patch(
    `/rest/firecrawlTrackedPages/${encodeURIComponent(trackedPageId)}`,
    patch,
  );
};

export const createWebSignal = async (
  payload: Record<string, unknown>,
): Promise<string | undefined> => {
  const response = await restClient().post<unknown>(
    '/rest/firecrawlWebSignals',
    payload,
  );

  return extractSingleRecord<{ id: string }>(response, [
    'createFirecrawlWebSignal',
    'firecrawlWebSignal',
  ])?.id;
};

export const listWebSignalsByCompany = async (
  companyId: string,
  options: { sinceIso?: string; maxRecords?: number } = {},
): Promise<WebSignalRecord[]> =>
  listRecords<WebSignalRecord>('firecrawlWebSignals', {
    filter: options.sinceIso
      ? `and(companyId[eq]:${quoteFilterValue(companyId)},detectedAt[gte]:${quoteFilterValue(options.sinceIso)})`
      : `companyId[eq]:${quoteFilterValue(companyId)}`,
    orderBy: 'detectedAt[DescNullsLast]',
    maxRecords: options.maxRecords ?? 200,
  });

export const createTaskForCompany = async ({
  title,
  markdown,
  companyId,
  assigneeId,
}: {
  title: string;
  markdown: string;
  companyId: string;
  assigneeId?: string | null;
}): Promise<string | undefined> => {
  const response = await restClient().post<unknown>('/rest/tasks', {
    title,
    status: 'TODO',
    bodyV2: { markdown },
    ...(isNonEmptyString(assigneeId) ? { assigneeId } : {}),
  });
  const taskId = extractSingleRecord<{ id: string }>(response, [
    'createTask',
    'task',
  ])?.id;

  if (taskId) {
    await restClient().post('/rest/taskTargets', {
      taskId,
      targetCompanyId: companyId,
    });
  }

  return taskId;
};
