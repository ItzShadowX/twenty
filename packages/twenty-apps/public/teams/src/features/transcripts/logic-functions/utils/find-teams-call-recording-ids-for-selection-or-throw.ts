import { type CoreApiClient } from 'twenty-client-sdk/core';

import { type TeamsCallSummarySelectionObject } from 'src/features/transcripts/logic-functions/types/teams-call-summary-selection.type';
import { findLatestTeamsCallRecordingIdsForCalendarEventsOrThrow } from 'src/features/transcripts/logic-functions/utils/find-latest-teams-call-recording-ids-for-calendar-events-or-throw';
import { findTeamsCallRecordingIdsOrThrow } from 'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-or-throw';

export const findTeamsCallRecordingIdsForSelectionOrThrow = async ({
  coreApiClient,
  objectName,
  recordIds,
}: {
  coreApiClient: Pick<CoreApiClient, 'query'>;
  objectName: TeamsCallSummarySelectionObject;
  recordIds: string[];
}): Promise<string[]> =>
  objectName === 'callRecordings'
    ? findTeamsCallRecordingIdsOrThrow({
        coreApiClient,
        callRecordingIds: recordIds,
      })
    : findLatestTeamsCallRecordingIdsForCalendarEventsOrThrow({
        coreApiClient,
        calendarEventIds: recordIds,
      });
