import { enqueueJobs } from 'twenty-sdk/logic-function';

import { TEAMS_SUMMARIZE_CALL_RECORDING_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { TEAMS_TRANSCRIPT_SUMMARY_JOB_RETRY_LIMIT } from 'src/features/transcripts/logic-functions/constants/teams-transcript-summary-job-retry-limit';

export const enqueueTeamsCallSummaryRegenerationsOrThrow = async (
  callRecordingIds: string[],
): Promise<void> => {
  if (callRecordingIds.length === 0) {
    return;
  }

  await enqueueJobs({
    logicFunctionUniversalIdentifier:
      TEAMS_SUMMARIZE_CALL_RECORDING_UNIVERSAL_IDENTIFIER,
    jobs: callRecordingIds.map((callRecordingId) => ({
      payload: { callRecordingId, shouldRegenerateExistingSummary: true },
    })),
    retryLimit: TEAMS_TRANSCRIPT_SUMMARY_JOB_RETRY_LIMIT,
  });
};
