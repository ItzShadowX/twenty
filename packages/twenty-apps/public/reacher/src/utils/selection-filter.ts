import { isObject } from '@sniptt/guards';
import { RestApiClient } from 'twenty-client-sdk/rest';

import { type VerificationTarget } from 'src/types/verification.types';

export type SelectionFilter = Record<string, unknown>;

const PAGE_SIZE = 200;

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

const capitalize = (value: string) =>
  `${value.charAt(0).toUpperCase()}${value.slice(1)}`;

// The object is only known at runtime, so the query is built by name instead of through the typed client.
const queryConnection = async ({
  target,
  filter,
  selection,
  variables = {},
  variableDefinitions = '',
  connectionArguments = '',
}: {
  target: VerificationTarget;
  filter: SelectionFilter;
  selection: string;
  variables?: Record<string, unknown>;
  variableDefinitions?: string;
  connectionArguments?: string;
}) => {
  const filterType = `${capitalize(target.objectNameSingular)}FilterInput`;
  const response = await new RestApiClient().post<ConnectionResponse>(
    '/graphql',
    {
      query: `query ($filter: ${filterType}${variableDefinitions}) { ${target.objectNamePlural}(filter: $filter${connectionArguments}) { ${selection} } }`,
      variables: { filter, ...variables },
    },
  );
  const firstError = response.errors?.[0]?.message;

  if (firstError !== undefined) {
    throw new Error(firstError);
  }

  return response.data?.[target.objectNamePlural] ?? null;
};

export const countRecordsMatching = async (
  target: VerificationTarget,
  filter: SelectionFilter,
): Promise<number> =>
  (await queryConnection({ target, filter, selection: 'totalCount' }))
    ?.totalCount ?? 0;

export const listRecordIdsPage = async (
  target: VerificationTarget,
  filter: SelectionFilter,
  after?: string,
): Promise<{ recordIds: string[]; nextCursor?: string }> => {
  const connection = await queryConnection({
    target,
    filter,
    selection: 'edges { node { id } } pageInfo { hasNextPage endCursor }',
    variables: { first: PAGE_SIZE, after: after ?? null },
    variableDefinitions: ', $first: Int, $after: String',
    connectionArguments: ', first: $first, after: $after',
  });

  return {
    recordIds: (connection?.edges ?? []).map((edge) => edge.node.id),
    nextCursor:
      connection?.pageInfo?.hasNextPage === true &&
      typeof connection.pageInfo.endCursor === 'string'
        ? connection.pageInfo.endCursor
        : undefined,
  };
};
