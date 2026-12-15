import { isNonEmptyString, isObject } from '@sniptt/guards';
import { type CoreApiClient } from 'twenty-client-sdk/core';

import { TWENTY_QUERY_MAX_RECORDS } from 'src/features/transcripts/logic-functions/constants/twenty-query-max-records';
import { type TeamsCallSummarySelection } from 'src/features/transcripts/logic-functions/types/teams-call-summary-selection.type';

type SelectionConnection = {
  totalCount?: number;
  edges?: { node: { id: string } }[];
  pageInfo?: { hasNextPage?: boolean; endCursor?: string | null };
};

export const readTeamsCallSummarySelection = (body: {
  callRecordingFilter?: unknown;
  calendarEventFilter?: unknown;
}): TeamsCallSummarySelection | null => {
  if (isObject(body.callRecordingFilter)) {
    return {
      objectName: 'callRecordings',
      filter: body.callRecordingFilter as Record<string, unknown>,
    };
  }

  if (isObject(body.calendarEventFilter)) {
    return {
      objectName: 'calendarEvents',
      filter: body.calendarEventFilter as Record<string, unknown>,
    };
  }

  return null;
};

export const countTeamsCallSummarySelectionOrThrow = async (
  coreApiClient: Pick<CoreApiClient, 'query'>,
  selection: TeamsCallSummarySelection,
): Promise<number> => {
  const queryResult: Record<string, SelectionConnection | undefined> =
    await coreApiClient.query({
      [selection.objectName]: {
        __args: { filter: selection.filter, first: 1 },
        totalCount: true,
      },
    } as Parameters<CoreApiClient['query']>[0]);

  return queryResult[selection.objectName]?.totalCount ?? 0;
};

export const listTeamsCallSummarySelectionPageOrThrow = async (
  coreApiClient: Pick<CoreApiClient, 'query'>,
  selection: TeamsCallSummarySelection,
  after?: string,
): Promise<{ recordIds: string[]; nextCursor?: string }> => {
  const queryResult: Record<string, SelectionConnection | undefined> =
    await coreApiClient.query({
      [selection.objectName]: {
        __args: {
          filter: selection.filter,
          first: TWENTY_QUERY_MAX_RECORDS,
          ...(isNonEmptyString(after) ? { after } : {}),
        },
        edges: { node: { id: true } },
        pageInfo: { hasNextPage: true, endCursor: true },
      },
    } as Parameters<CoreApiClient['query']>[0]);
  const connection = queryResult[selection.objectName];
  const endCursor = connection?.pageInfo?.endCursor;

  return {
    recordIds: (connection?.edges ?? []).map(({ node }) => node.id),
    nextCursor:
      connection?.pageInfo?.hasNextPage === true && isNonEmptyString(endCursor)
        ? endCursor
        : undefined,
  };
};
