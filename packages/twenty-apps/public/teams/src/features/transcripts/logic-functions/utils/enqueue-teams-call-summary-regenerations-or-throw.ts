import { enqueueJobs } from 'twenty-sdk/logic-function';

import { TEAMS_SUMMARIZE_CALL_RECORDING_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { MAX_JOBS_PER_ENQUEUE_JOBS_CALL } from 'src/features/transcripts/logic-functions/constants/max-jobs-per-enqueue-jobs-call';
import { TEAMS_TRANSCRIPT_SUMMARY_JOB_RETRY_LIMIT } from 'src/features/transcripts/logic-functions/constants/teams-transcript-summary-job-retry-limit';
import { chunkIntoBatches } from 'src/features/transcripts/logic-functions/utils/chunk-into-batches';

export const enqueueTeamsCallSummaryRegenerationsOrThrow = async (
  callRecordingIds: string[],
): Promise<void> => {
  if (callRecordingIds.length === 0) {
    return;
  }

  for (const callRecordingIdBatch of chunkIntoBatches(
    callRecordingIds,
    MAX_JOBS_PER_ENQUEUE_JOBS_CALL,
  )) {
    await enqueueJobs({
      logicFunctionUniversalIdentifier:
        TEAMS_SUMMARIZE_CALL_RECORDING_UNIVERSAL_IDENTIFIER,
      jobs: callRecordingIdBatch.map((callRecordingId) => ({
        payload: { callRecordingId, shouldRegenerateExistingSummary: true },
      })),
      retryLimit: TEAMS_TRANSCRIPT_SUMMARY_JOB_RETRY_LIMIT,
    });
  }
};
