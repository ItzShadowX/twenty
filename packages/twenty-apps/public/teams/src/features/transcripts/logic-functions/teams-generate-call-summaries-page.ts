import { isNonEmptyString, isObject } from '@sniptt/guards';
import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { enqueueJobs } from 'twenty-sdk/logic-function';

import { TEAMS_GENERATE_CALL_SUMMARIES_PAGE_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { type TeamsCallSummarySelection } from 'src/features/transcripts/logic-functions/types/teams-call-summary-selection.type';
import { enqueueTeamsCallSummaryRegenerationsOrThrow } from 'src/features/transcripts/logic-functions/utils/enqueue-teams-call-summary-regenerations-or-throw';
import { findTeamsCallRecordingIdsForSelectionOrThrow } from 'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-for-selection-or-throw';
import { isTeamsTranscriptSummaryEnabled } from 'src/features/transcripts/logic-functions/utils/is-teams-transcript-summary-enabled';
import { listTeamsCallSummarySelectionPageOrThrow } from 'src/features/transcripts/logic-functions/utils/teams-call-summary-selection';

export type TeamsGenerateCallSummariesPagePayload =
  TeamsCallSummarySelection & {
    after?: string;
  };

export const enqueueTeamsGenerateCallSummariesPageOrThrow = async (
  payload: TeamsGenerateCallSummariesPagePayload,
): Promise<void> => {
  await enqueueJobs({
    logicFunctionUniversalIdentifier:
      TEAMS_GENERATE_CALL_SUMMARIES_PAGE_UNIVERSAL_IDENTIFIER,
    jobs: [{ payload }],
    retryLimit: 2,
  });
};

export const teamsGenerateCallSummariesPageHandler = async (payload: {
  objectName?: unknown;
  filter?: unknown;
  after?: unknown;
}): Promise<{ queuedCallRecordingCount: number; hasNextPage: boolean }> => {
  const { objectName, filter, after } = payload;

  if (
    !isTeamsTranscriptSummaryEnabled() ||
    (objectName !== 'callRecordings' && objectName !== 'calendarEvents') ||
    !isObject(filter)
  ) {
    return { queuedCallRecordingCount: 0, hasNextPage: false };
  }

  const selection: TeamsCallSummarySelection = {
    objectName,
    filter: filter as Record<string, unknown>,
  };
  const coreApiClient = new CoreApiClient();
  const { recordIds, nextCursor } =
    await listTeamsCallSummarySelectionPageOrThrow(
      coreApiClient,
      selection,
      isNonEmptyString(after) ? after : undefined,
    );
  const callRecordingIds = await findTeamsCallRecordingIdsForSelectionOrThrow({
    coreApiClient,
    objectName,
    recordIds,
  });

  // The next page is queued before this page's work so a retry never runs a page's work twice.
  if (isNonEmptyString(nextCursor)) {
    await enqueueTeamsGenerateCallSummariesPageOrThrow({
      ...selection,
      after: nextCursor,
    });
  }

  try {
    await enqueueTeamsCallSummaryRegenerationsOrThrow(callRecordingIds);
  } catch (error) {
    console.error(
      `Teams: could not queue summaries for a page of ${callRecordingIds.length} call recordings`,
      error,
    );

    return {
      queuedCallRecordingCount: 0,
      hasNextPage: isNonEmptyString(nextCursor),
    };
  }

  return {
    queuedCallRecordingCount: callRecordingIds.length,
    hasNextPage: isNonEmptyString(nextCursor),
  };
};

export default defineLogicFunction({
  universalIdentifier: TEAMS_GENERATE_CALL_SUMMARIES_PAGE_UNIVERSAL_IDENTIFIER,
  name: 'teams-generate-call-summaries-page',
  description:
    'Queues summary regeneration for one page of a select-all selection, then queues the next page.',
  timeoutSeconds: 120,
  handler: teamsGenerateCallSummariesPageHandler,
});
