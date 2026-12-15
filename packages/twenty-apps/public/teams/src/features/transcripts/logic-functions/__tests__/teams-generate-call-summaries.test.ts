import { beforeEach, describe, expect, it, vi } from 'vitest';

import { teamsGenerateCallSummariesHandler } from 'src/features/transcripts/logic-functions/teams-generate-call-summaries';
import { enqueueTeamsGenerateCallSummariesPageOrThrow } from 'src/features/transcripts/logic-functions/teams-generate-call-summaries-page';
import { enqueueTeamsCallSummaryRegenerationsOrThrow } from 'src/features/transcripts/logic-functions/utils/enqueue-teams-call-summary-regenerations-or-throw';
import { countTeamsCallSummarySelectionOrThrow } from 'src/features/transcripts/logic-functions/utils/teams-call-summary-selection';
import { findTeamsCallRecordingIdsOrThrow } from 'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-or-throw';
import { regenerateTeamsCallSummaries } from 'src/features/transcripts/logic-functions/utils/regenerate-teams-call-summaries';

vi.mock('twenty-client-sdk/core', () => ({ CoreApiClient: vi.fn() }));

vi.mock(
  'src/features/transcripts/logic-functions/utils/is-teams-transcript-summary-enabled',
  () => ({ isTeamsTranscriptSummaryEnabled: () => true }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/find-teams-call-recording-ids-or-throw',
  () => ({ findTeamsCallRecordingIdsOrThrow: vi.fn() }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/enqueue-teams-call-summary-regenerations-or-throw',
  () => ({ enqueueTeamsCallSummaryRegenerationsOrThrow: vi.fn() }),
);

vi.mock(
  'src/features/transcripts/logic-functions/teams-generate-call-summaries-page',
  () => ({ enqueueTeamsGenerateCallSummariesPageOrThrow: vi.fn() }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/teams-call-summary-selection',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    countTeamsCallSummarySelectionOrThrow: vi.fn(),
  }),
);

vi.mock(
  'src/features/transcripts/logic-functions/utils/regenerate-teams-call-summaries',
  () => ({ regenerateTeamsCallSummaries: vi.fn() }),
);

const buildCallRecordingIds = (count: number) =>
  Array.from({ length: count }, (_, index) => `recording-${index}`);

const buildRoutePayload = (body: Record<string, unknown>) => ({
  headers: {},
  queryStringParameters: {},
  pathParameters: {},
  body,
  isBase64Encoded: false,
  requestContext: { http: { method: 'POST', path: '/' } },
  userWorkspaceId: null,
});

describe('teamsGenerateCallSummariesHandler', () => {
  beforeEach(() => {
    vi.mocked(findTeamsCallRecordingIdsOrThrow).mockReset();
    vi.mocked(regenerateTeamsCallSummaries).mockReset();
    vi.mocked(enqueueTeamsCallSummaryRegenerationsOrThrow).mockReset();
    vi.mocked(enqueueTeamsGenerateCallSummariesPageOrThrow).mockReset();
    vi.mocked(countTeamsCallSummarySelectionOrThrow).mockReset();
    vi.mocked(regenerateTeamsCallSummaries).mockResolvedValue({
      summarizedCallRecordingIds: [],
      unavailableCallRecordingIds: [],
      failedCallRecordingIds: [],
      skippedCallRecordingIds: [],
    });
  });

  it('should regenerate up to 20 Teams call recordings', async () => {
    const callRecordingIds = buildCallRecordingIds(20);

    vi.mocked(findTeamsCallRecordingIdsOrThrow).mockResolvedValue(
      callRecordingIds,
    );

    await expect(
      teamsGenerateCallSummariesHandler(
        buildRoutePayload({ callRecordingIds }),
      ),
    ).resolves.toMatchObject({ outcome: 'processed' });
    expect(regenerateTeamsCallSummaries).toHaveBeenCalledWith(
      expect.objectContaining({ callRecordingIds }),
    );
  });

  it('should queue more than 20 Teams call recordings instead of running the agent inline', async () => {
    const callRecordingIds = buildCallRecordingIds(21);

    vi.mocked(findTeamsCallRecordingIdsOrThrow).mockResolvedValue(
      callRecordingIds,
    );

    await expect(
      teamsGenerateCallSummariesHandler(
        buildRoutePayload({ callRecordingIds }),
      ),
    ).resolves.toEqual({ outcome: 'queued', count: 21 });
    expect(enqueueTeamsCallSummaryRegenerationsOrThrow).toHaveBeenCalledWith(
      callRecordingIds,
    );
    expect(regenerateTeamsCallSummaries).not.toHaveBeenCalled();
  });

  it('should count a select-all selection without queueing work', async () => {
    vi.mocked(countTeamsCallSummarySelectionOrThrow).mockResolvedValue(450);

    await expect(
      teamsGenerateCallSummariesHandler(
        buildRoutePayload({ calendarEventFilter: {}, countOnly: true }),
      ),
    ).resolves.toEqual({ outcome: 'counted', count: 450 });
    expect(enqueueTeamsGenerateCallSummariesPageOrThrow).not.toHaveBeenCalled();
  });

  it('should queue the first page of a select-all selection', async () => {
    const filter = { id: { notIn: ['excluded'] } };

    vi.mocked(countTeamsCallSummarySelectionOrThrow).mockResolvedValue(450);

    await expect(
      teamsGenerateCallSummariesHandler(
        buildRoutePayload({ callRecordingFilter: filter }),
      ),
    ).resolves.toEqual({ outcome: 'queued', count: 450 });
    expect(enqueueTeamsGenerateCallSummariesPageOrThrow).toHaveBeenCalledWith({
      objectName: 'callRecordings',
      filter,
    });
  });
});
