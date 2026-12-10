import {
  RestApiClient,
  RestApiClientError,
  type RestApiRequestOptions,
} from 'twenty-client-sdk/rest';

import { type VerificationRecord } from 'src/types/verification.types';

// Behind an IP-restricted proxy, calls from the worker container to SERVER_URL
// can get 403; the internal Compose service URL avoids that hairpin.
const INTERNAL_TWENTY_BASE_URL = 'http://server:3000';

const isProxyBlocked = (error: unknown) =>
  (error instanceof RestApiClientError && error.status === 403) ||
  (error instanceof Error && /\b403\b/.test(error.message));

const withInternalFallback = async <TResult>(
  run: (client: RestApiClient) => Promise<TResult>,
): Promise<TResult> => {
  try {
    return await run(new RestApiClient());
  } catch (error) {
    if (!isProxyBlocked(error)) {
      throw error;
    }

    return run(new RestApiClient({ baseUrl: INTERNAL_TWENTY_BASE_URL }));
  }
};

export const isNotFoundError = (error: unknown) =>
  error instanceof RestApiClientError && error.status === 404;

const quote = (value: string) => JSON.stringify(value);

export const buildIdInFilter = (ids: string[]) =>
  `id[in]:[${ids.map(quote).join(',')}]`;

const readRecordFromEnvelope = (
  response: unknown,
): VerificationRecord | null => {
  const data = (response as { data?: Record<string, unknown> } | null)?.data;

  if (data === undefined || data === null || typeof data !== 'object') {
    return null;
  }

  const record = Object.values(data).find(
    (value) => value !== null && typeof value === 'object' && 'id' in value,
  );

  return (record as VerificationRecord | undefined) ?? null;
};

export const getRecord = async ({
  objectNamePlural,
  recordId,
}: {
  objectNamePlural: string;
  recordId: string;
}): Promise<VerificationRecord | null> => {
  try {
    const response = await withInternalFallback((client) =>
      client.get<unknown>(
        `/rest/${objectNamePlural}/${encodeURIComponent(recordId)}`,
        { query: { depth: 0 } },
      ),
    );

    return readRecordFromEnvelope(response);
  } catch (error) {
    if (isNotFoundError(error)) {
      return null;
    }

    throw error;
  }
};

export type RecordsPage = {
  records: VerificationRecord[];
  hasNextPage: boolean;
  endCursor?: string;
};

export const findRecordsPage = async ({
  objectNamePlural,
  filter,
  orderBy,
  limit,
  startingAfter,
}: {
  objectNamePlural: string;
  filter: string;
  orderBy?: string;
  limit: number;
  startingAfter?: string;
}): Promise<RecordsPage> => {
  const query: RestApiRequestOptions['query'] = {
    filter,
    limit,
    depth: 0,
    ...(orderBy === undefined ? {} : { order_by: orderBy }),
    ...(startingAfter === undefined ? {} : { starting_after: startingAfter }),
  };

  const response = await withInternalFallback((client) =>
    client.get<{
      data?: Record<string, unknown>;
      pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
    }>(`/rest/${objectNamePlural}`, { query }),
  );

  const records = response?.data?.[objectNamePlural];

  return {
    records: Array.isArray(records) ? (records as VerificationRecord[]) : [],
    hasNextPage: response?.pageInfo?.hasNextPage === true,
    endCursor: response?.pageInfo?.endCursor ?? undefined,
  };
};

export const findRecords = async (
  parameters: Omit<Parameters<typeof findRecordsPage>[0], 'startingAfter'>,
): Promise<VerificationRecord[]> => (await findRecordsPage(parameters)).records;

export const updateRecord = async ({
  objectNamePlural,
  recordId,
  data,
}: {
  objectNamePlural: string;
  recordId: string;
  data: Record<string, unknown>;
}): Promise<void> => {
  await withInternalFallback((client) =>
    client.patch(
      `/rest/${objectNamePlural}/${encodeURIComponent(recordId)}`,
      data,
      { query: { depth: 0 } },
    ),
  );
};

export const updateRecords = async ({
  objectNamePlural,
  recordIds,
  data,
}: {
  objectNamePlural: string;
  recordIds: string[];
  data: Record<string, unknown>;
}): Promise<void> => {
  if (recordIds.length === 0) {
    return;
  }

  await withInternalFallback((client) =>
    client.patch(`/rest/${objectNamePlural}`, data, {
      query: { filter: buildIdInFilter(recordIds), depth: 0 },
    }),
  );
};
