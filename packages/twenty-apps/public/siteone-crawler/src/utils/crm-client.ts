import { isNonEmptyString, isObject } from '@sniptt/guards';
import { RestApiClient } from 'twenty-client-sdk/rest';

export type CompanyRecord = {
  id: string;
  name?: string | null;
  domainName?: { primaryLinkUrl?: string | null } | null;
  siteoneStatus?: string | null;
  siteoneCrawledAt?: string | null;
};

const MAX_PAGE_SIZE = 200;

const unwrapData = (response: unknown): Record<string, unknown> => {
  if (!isObject(response)) {
    return {};
  }

  const envelope = response as Record<string, unknown>;

  return isObject(envelope.data)
    ? (envelope.data as Record<string, unknown>)
    : envelope;
};

const readEndCursor = (response: unknown): string | null => {
  const pageInfo = isObject(response)
    ? ((response as { pageInfo?: unknown }).pageInfo as
        | { hasNextPage?: boolean; endCursor?: string | null }
        | undefined)
    : undefined;

  return pageInfo?.hasNextPage && isNonEmptyString(pageInfo.endCursor)
    ? pageInfo.endCursor
    : null;
};

export const quoteFilterValue = (value: string): string =>
  `"${value.replace(/"/g, '\\"')}"`;

export const listRecords = async <TRecord>(
  pluralName: string,
  options: { filter?: string; orderBy?: string; maxRecords?: number } = {},
): Promise<TRecord[]> => {
  const maxRecords = options.maxRecords ?? MAX_PAGE_SIZE;
  const records: TRecord[] = [];
  let cursor: string | null = null;

  do {
    const response: unknown = await new RestApiClient().get<unknown>(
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
    const list = unwrapData(response)[pluralName];

    records.push(...(Array.isArray(list) ? (list as TRecord[]) : []));
    cursor = readEndCursor(response);
  } while (cursor && records.length < maxRecords);

  return records.slice(0, maxRecords);
};

export const getCompany = async (
  companyId: string,
): Promise<CompanyRecord | null> => {
  const response = await new RestApiClient().get<unknown>(
    `/rest/companies/${encodeURIComponent(companyId)}`,
  );
  const data = unwrapData(response);
  const company = data.company ?? data;

  return isObject(company) && 'id' in (company as object)
    ? (company as CompanyRecord)
    : null;
};

export const updateCompany = async (
  companyId: string,
  patch: Record<string, unknown>,
): Promise<void> => {
  await new RestApiClient().patch(
    `/rest/companies/${encodeURIComponent(companyId)}`,
    patch,
  );
};

export const updateCompanies = async (
  companyIds: string[],
  patch: Record<string, unknown>,
): Promise<void> => {
  if (companyIds.length === 0) {
    return;
  }

  await new RestApiClient().patch('/rest/companies', patch, {
    query: {
      filter: `id[in]:[${companyIds.map(quoteFilterValue).join(',')}]`,
    },
  });
};

export const createAuditRecord = async (
  payload: Record<string, unknown>,
): Promise<string> => {
  const response = await new RestApiClient().post<unknown>(
    '/rest/siteoneAudits',
    payload,
  );
  const data = unwrapData(response);
  const record = data.createSiteoneAudit ?? data.siteoneAudit ?? data;

  if (!isObject(record) || !isNonEmptyString((record as { id?: unknown }).id)) {
    throw new Error('Could not create the SiteOne audit record.');
  }

  return (record as { id: string }).id;
};

export const updateAuditRecord = async (
  auditId: string,
  patch: Record<string, unknown>,
): Promise<void> => {
  await new RestApiClient().patch(
    `/rest/siteoneAudits/${encodeURIComponent(auditId)}`,
    patch,
  );
};
