import { isObject, isString } from '@sniptt/guards';
import { type CoreApiClient } from 'twenty-client-sdk/core';

import { TWENTY_PAGE_SIZE } from 'src/logic-functions/constants/twenty-page-size';
import { type ConnectionPage } from 'src/logic-functions/data/fetch-all-nodes.util';

export type CalendarEventSelectionFilter = Record<string, unknown>;

export const readCalendarEventSelectionFilter = (
  value: unknown,
): CalendarEventSelectionFilter | null =>
  isObject(value) ? (value as CalendarEventSelectionFilter) : null;

export const countCalendarEventsMatching = async (
  client: CoreApiClient,
  filter: CalendarEventSelectionFilter,
): Promise<number> => {
  const queryResult = await client.query({
    calendarEvents: {
      __args: {
        filter,
        first: 1,
      },
      totalCount: true,
    },
  });

  return (
    (queryResult.calendarEvents as { totalCount?: number } | undefined)
      ?.totalCount ?? 0
  );
};

export const listCalendarEventIdsPage = async (
  client: CoreApiClient,
  filter: CalendarEventSelectionFilter,
  after?: string,
): Promise<{ calendarEventIds: string[]; nextCursor?: string }> => {
  const queryResult = await client.query({
    calendarEvents: {
      __args: {
        filter,
        first: TWENTY_PAGE_SIZE,
        ...(after === undefined ? {} : { after }),
      },
      edges: { node: { id: true } },
      pageInfo: { hasNextPage: true, endCursor: true },
    },
  });

  const calendarEvents = queryResult.calendarEvents as
    | ConnectionPage<{ id: string }>
    | undefined;

  return {
    calendarEventIds: (calendarEvents?.edges ?? []).map((edge) => edge.node.id),
    nextCursor:
      calendarEvents?.pageInfo?.hasNextPage === true &&
      isString(calendarEvents.pageInfo.endCursor)
        ? calendarEvents.pageInfo.endCursor
        : undefined,
  };
};
