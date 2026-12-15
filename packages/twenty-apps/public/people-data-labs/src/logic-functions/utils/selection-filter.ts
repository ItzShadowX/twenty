import { isObject } from '@sniptt/guards';
import { RestApiClient } from 'twenty-client-sdk/rest';

export type SelectionFilter = Record<string, unknown>;

export type EnrichableObject = 'person' | 'company';

const PAGE_SIZE = 100;

const CONNECTIONS: Record<
  EnrichableObject,
  { field: string; filterType: string }
> = {
  person: { field: 'people', filterType: 'PersonFilterInput' },
  company: { field: 'companies', filterType: 'CompanyFilterInput' },
};

type ConnectionResponse = {
  data?: Record<
    string,
    {
      totalCount?: number;
      edges?: { node: { id: string } }[];
      pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
    } | null
  >;
  errors?: { message?: string }[];
};

export const readSelectionFilter = (value: unknown): SelectionFilter | null =>
  isObject(value) ? (value as SelectionFilter) : null;

const queryConnection = async ({
  objectName,
  filter,
  after,
}: {
  objectName: EnrichableObject;
  filter: SelectionFilter;
  after?: string;
}) => {
  const { field, filterType } = CONNECTIONS[objectName];
  const response = await new RestApiClient().post<ConnectionResponse>(
    '/graphql',
    {
      query: `query ($filter: ${filterType}, $first: Int, $after: String) { ${field}(filter: $filter, first: $first, after: $after) { totalCount edges { node { id } } pageInfo { hasNextPage endCursor } } }`,
      variables: { filter, first: PAGE_SIZE, after: after ?? null },
    },
  );
  const firstError = response.errors?.[0]?.message;

  if (firstError !== undefined) {
    throw new Error(firstError);
  }

  return response.data?.[field] ?? null;
};

export const countRecordsMatching = async (
  objectName: EnrichableObject,
  filter: SelectionFilter,
): Promise<number> =>
  (await queryConnection({ objectName, filter }))?.totalCount ?? 0;

export const listRecordIdsPage = async (
  objectName: EnrichableObject,
  filter: SelectionFilter,
  after?: string,
): Promise<{ recordIds: string[]; nextCursor?: string }> => {
  const connection = await queryConnection({ objectName, filter, after });

  return {
    recordIds: (connection?.edges ?? []).map((edge) => edge.node.id),
    nextCursor:
      connection?.pageInfo?.hasNextPage === true &&
      typeof connection.pageInfo.endCursor === 'string'
        ? connection.pageInfo.endCursor
        : undefined,
  };
};
