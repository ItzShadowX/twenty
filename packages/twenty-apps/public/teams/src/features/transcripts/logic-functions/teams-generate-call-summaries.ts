import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { TEAMS_GENERATE_CALL_SUMMARIES_ROUTE_PATH } from 'src/features/transcripts/constants/teams-generate-call-summaries-route-path';
import { TEAMS_GENERATE_CALL_SUMMARIES_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { TEAMS_GENERATE_CALL_SUMMARIES_MAX_SYNCHRONOUS_CALL_RECORDINGS } from 'src/features/transcripts/logic-functions/constants/teams-generate-call-summaries-max-synchronous-call-recordings';
import { TEAMS_GENERATE_CALL_SUMMARIES_TIMEOUT_SECONDS } from 'src/features/transcripts/logic-functions/constants/teams-generate-call-summaries-timeout-seconds';
import { type TeamsGenerateCallSummariesResult } from 'src/features/transcripts/logic-functions/types/teams-generate-call-summaries-result.type';
import { enqueueTeamsGenerateCallSummariesPageOrThrow } from 'src/features/transcripts/logic-functions/teams-generate-call-summaries-page';
import { enqueueTeamsCallSummaryRegenerationsOrThrow } from 'src/features/transcripts/logic-functions/utils/enqueue-teams-call-summary-regenerations-or-throw';
import { findTeamsCallRecordingIdsForSelectionOrThrow } from 'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-for-selection-or-throw';
import { isTeamsTranscriptSummaryEnabled } from 'src/features/transcripts/logic-functions/utils/is-teams-transcript-summary-enabled';
import { parseRecordIds } from 'src/features/transcripts/logic-functions/utils/parse-record-ids';
import { regenerateTeamsCallSummaries } from 'src/features/transcripts/logic-functions/utils/regenerate-teams-call-summaries';
import {
  countTeamsCallSummarySelectionOrThrow,
  readTeamsCallSummarySelection,
} from 'src/features/transcripts/logic-functions/utils/teams-call-summary-selection';

export const teamsGenerateCallSummariesHandler = async (
  routePayload: RoutePayload<{
    callRecordingIds?: unknown;
    calendarEventIds?: unknown;
    callRecordingFilter?: unknown;
    calendarEventFilter?: unknown;
    countOnly?: unknown;
  }>,
): Promise<TeamsGenerateCallSummariesResult> => {
  if (!isTeamsTranscriptSummaryEnabled()) {
    return { outcome: 'disabled' };
  }

  const body = routePayload.body ?? {};
  const coreApiClient = new CoreApiClient();
  const selection = readTeamsCallSummarySelection(body);

  if (selection !== null) {
    const count = await countTeamsCallSummarySelectionOrThrow(
      coreApiClient,
      selection,
    );

    if (body.countOnly === true) {
      return { outcome: 'counted', count };
    }

    if (count === 0) {
      return { outcome: 'nothing-selected' };
    }

    await enqueueTeamsGenerateCallSummariesPageOrThrow(selection);

    return { outcome: 'queued', count };
  }

  const callRecordingIds = parseRecordIds(body.callRecordingIds);
  const calendarEventIds = parseRecordIds(body.calendarEventIds);

  if (callRecordingIds.length === 0 && calendarEventIds.length === 0) {
    return { outcome: 'nothing-selected' };
  }

  const teamsCallRecordingIds =
    await findTeamsCallRecordingIdsForSelectionOrThrow({
      coreApiClient,
      ...(callRecordingIds.length > 0
        ? { objectName: 'callRecordings', recordIds: callRecordingIds }
        : { objectName: 'calendarEvents', recordIds: calendarEventIds }),
    });

  if (teamsCallRecordingIds.length === 0) {
    return { outcome: 'no-teams-call-recordings' };
  }

  // Agent runs happen one by one inside this request, so larger selections go to the queue.
  if (
    teamsCallRecordingIds.length >
    TEAMS_GENERATE_CALL_SUMMARIES_MAX_SYNCHRONOUS_CALL_RECORDINGS
  ) {
    await enqueueTeamsCallSummaryRegenerationsOrThrow(teamsCallRecordingIds);

    return { outcome: 'queued', count: teamsCallRecordingIds.length };
  }

  return {
    outcome: 'processed',
    ...(await regenerateTeamsCallSummaries({
      coreApiClient,
      callRecordingIds: teamsCallRecordingIds,
    })),
  };
};

export default defineLogicFunction({
  universalIdentifier: TEAMS_GENERATE_CALL_SUMMARIES_UNIVERSAL_IDENTIFIER,
  name: 'teams-generate-call-summaries',
  description:
    'Writes or rewrites the AI summary of the Microsoft Teams Call Recordings selected directly or through their calendar events.',
  timeoutSeconds: TEAMS_GENERATE_CALL_SUMMARIES_TIMEOUT_SECONDS,
  handler: teamsGenerateCallSummariesHandler,
  httpRouteTriggerSettings: {
    path: TEAMS_GENERATE_CALL_SUMMARIES_ROUTE_PATH,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
