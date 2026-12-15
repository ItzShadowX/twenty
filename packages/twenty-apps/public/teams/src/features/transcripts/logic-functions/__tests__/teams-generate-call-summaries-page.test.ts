import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enqueueJobs } from 'twenty-sdk/logic-function';

import { TEAMS_GENERATE_CALL_SUMMARIES_PAGE_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { teamsGenerateCallSummariesPageHandler } from 'src/features/transcripts/logic-functions/teams-generate-call-summaries-page';
import { enqueueTeamsCallSummaryRegenerationsOrThrow } from 'src/features/transcripts/logic-functions/utils/enqueue-teams-call-summary-regenerations-or-throw';
import { findTeamsCallRecordingIdsForSelectionOrThrow } from 'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-for-selection-or-throw';
import { listTeamsCallSummarySelectionPageOrThrow } from 'src/features/transcripts/logic-functions/utils/teams-call-summary-selection';

vi.mock('twenty-client-sdk/core', () => ({ CoreApiClient: class {} }));

vi.mock('twenty-sdk/logic-function', () => ({ enqueueJobs: vi.fn() }));

vi.mock(
  'src/features/transcripts/logic-functions/utils/is-teams-transcript-summary-enabled',
  () => ({ isTeamsTranscriptSummaryEnabled: () => true }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/teams-call-summary-selection',
  () => ({ listTeamsCallSummarySelectionPageOrThrow: vi.fn() }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-for-selection-or-throw',
  () => ({ findTeamsCallRecordingIdsForSelectionOrThrow: vi.fn() }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/enqueue-teams-call-summary-regenerations-or-throw',
  () => ({ enqueueTeamsCallSummaryRegenerationsOrThrow: vi.fn() }),
);

describe('teamsGenerateCallSummariesPageHandler', () => {
  beforeEach(() => {
    vi.mocked(enqueueJobs).mockReset();
    vi.mocked(enqueueTeamsCallSummaryRegenerationsOrThrow).mockReset();
    vi.mocked(findTeamsCallRecordingIdsForSelectionOrThrow).mockResolvedValue([
      'recording-1',
    ]);
  });

  it('should queue summaries for the page and then queue the next page', async () => {
    vi.mocked(listTeamsCallSummarySelectionPageOrThrow).mockResolvedValue({
      recordIds: ['event-1'],
      nextCursor: 'cursor-2',
    });

    await expect(
      teamsGenerateCallSummariesPageHandler({
        objectName: 'calendarEvents',
        filter: {},
      }),
    ).resolves.toEqual({ queuedCallRecordingCount: 1, hasNextPage: true });
    expect(enqueueTeamsCallSummaryRegenerationsOrThrow).toHaveBeenCalledWith([
      'recording-1',
    ]);
    expect(enqueueJobs).toHaveBeenCalledWith(
      expect.objectContaining({
        logicFunctionUniversalIdentifier:
          TEAMS_GENERATE_CALL_SUMMARIES_PAGE_UNIVERSAL_IDENTIFIER,
        jobs: [
          {
            payload: {
              objectName: 'calendarEvents',
              filter: {},
              after: 'cursor-2',
            },
          },
        ],
      }),
    );
  });

  it('should stop after the last page', async () => {
    vi.mocked(listTeamsCallSummarySelectionPageOrThrow).mockResolvedValue({
      recordIds: ['event-1'],
    });

    await expect(
      teamsGenerateCallSummariesPageHandler({
        objectName: 'callRecordings',
        filter: {},
        after: 'cursor-2',
      }),
    ).resolves.toEqual({ queuedCallRecordingCount: 1, hasNextPage: false });
    expect(enqueueJobs).not.toHaveBeenCalled();
  });
});
