import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';

import {
  GENERATE_CALL_RECORDING_SUMMARIES_PAGE_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
  REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import {
  type CalendarEventSelectionFilter,
  listCalendarEventIdsPage,
} from 'src/logic-functions/data/calendar-event-selection.util';
import { enqueueLogicFunctionJobs } from 'src/logic-functions/data/enqueue-logic-function-jobs.util';
import { findCallRecordingIdsForCalendarEvents } from 'src/logic-functions/data/find-call-recording-ids-for-calendar-events.util';
import { fetchWithRateLimitRetry } from 'src/logic-functions/utils/fetch-with-rate-limit-retry.util';
import { isCallRecordingSummaryEnabled } from 'src/logic-functions/utils/is-call-recording-summary-enabled.util';

export type GenerateCallRecordingSummariesPagePayload = {
  calendarEventFilter: CalendarEventSelectionFilter;
  after?: string;
};

export const enqueueCallRecordingSummariesPage = (
  payload: GenerateCallRecordingSummariesPagePayload,
) =>
  enqueueLogicFunctionJobs({
    logicFunctionUniversalIdentifier:
      GENERATE_CALL_RECORDING_SUMMARIES_PAGE_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
    payloads: [payload],
  });

// One page of calendar events per run, then the job queues itself for the next page, so selections of any size fit the run timeout.
export const generateCallRecordingSummariesPageHandler = async (
  payload: GenerateCallRecordingSummariesPagePayload,
): Promise<object> => {
  if (!isCallRecordingSummaryEnabled()) {
    return { outcome: 'disabled' };
  }

  // Runs as the user who made the selection, so it only reaches records they can see.
  const client = new CoreApiClient({ fetch: fetchWithRateLimitRetry });
  const { calendarEventIds, nextCursor } = await listCalendarEventIdsPage(
    client,
    payload.calendarEventFilter,
    payload.after,
  );
  const callRecordingIds = await findCallRecordingIdsForCalendarEvents(client, {
    calendarEventIds,
  });

  // The next page is queued before this page's work so a retry never runs a page's work twice.
  if (nextCursor !== undefined) {
    await enqueueCallRecordingSummariesPage({ ...payload, after: nextCursor });
  }

  try {
    await enqueueLogicFunctionJobs({
      logicFunctionUniversalIdentifier:
        REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
      payloads: callRecordingIds.map((callRecordingId) => ({
        callRecordingId,
      })),
    });
  } catch (error) {
    console.error(
      `Call recorder: could not queue summaries for a page of ${callRecordingIds.length} call recordings`,
      error,
    );

    return { outcome: 'failed', nextCursor };
  }

  return {
    outcome: 'queued',
    queuedCallRecordingCount: callRecordingIds.length,
    nextCursor,
  };
};

export default defineLogicFunction({
  universalIdentifier:
    GENERATE_CALL_RECORDING_SUMMARIES_PAGE_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
  name: 'generate-call-recording-summaries-page',
  description:
    'Queued worker that queues summary generation for the call recordings of one page of selected calendar events, then queues the next page.',
  timeoutSeconds: 120,
  handler: generateCallRecordingSummariesPageHandler,
});
