export type TeamsGenerateCallSummariesResult =
  | {
      outcome: 'disabled' | 'nothing-selected' | 'no-teams-call-recordings';
    }
  | { outcome: 'counted' | 'queued'; count: number }
  | {
      outcome: 'processed';
      summarizedCallRecordingIds: string[];
      unavailableCallRecordingIds: string[];
      failedCallRecordingIds: string[];
      skippedCallRecordingIds: string[];
    };
