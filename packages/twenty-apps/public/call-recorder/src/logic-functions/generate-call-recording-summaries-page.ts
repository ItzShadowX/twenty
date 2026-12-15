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
import { createCoreApiClientRunningAsApplication } from 'src/logic-functions/utils/create-core-api-client-running-as-application.util';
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

  const client = createCoreApiClientRunningAsApplication();
  const { calendarEventIds, nextCursor } = await listCalendarEventIdsPage(
    client,
    payload.calendarEventFilter,
    payload.after,
  );
  const callRecordingIds = await findCallRecordingIdsForCalendarEvents(client, {
    calendarEventIds,
  });

  await enqueueLogicFunctionJobs({
    logicFunctionUniversalIdentifier:
      REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
    payloads: callRecordingIds.map((callRecordingId) => ({ callRecordingId })),
  });

  if (nextCursor !== undefined) {
    await enqueueCallRecordingSummariesPage({ ...payload, after: nextCursor });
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
