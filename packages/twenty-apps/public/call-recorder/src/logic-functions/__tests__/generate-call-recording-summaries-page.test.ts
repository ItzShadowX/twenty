import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type RoutePayload } from 'twenty-sdk/define';

import {
  GENERATE_CALL_RECORDING_SUMMARIES_PAGE_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
  REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { generateCallRecordingSummariesHandler } from 'src/logic-functions/generate-call-recording-summaries';
import { generateCallRecordingSummariesPageHandler } from 'src/logic-functions/generate-call-recording-summaries-page';

const queryMock = vi.hoisted(() => vi.fn());
const enqueueJobsMock = vi.hoisted(() => vi.fn());

vi.mock('twenty-client-sdk/core', () => ({
  CoreApiClient: class {
    query = queryMock;
  },
}));

vi.mock('twenty-sdk/logic-function', () => ({
  enqueueJobs: enqueueJobsMock,
}));

const FILTER = { title: { ilike: '%sync%' } };

const buildRoutePayload = (body: object): RoutePayload<object> =>
  ({
    body,
    headers: {},
    queryStringParameters: {},
    pathParameters: {},
    isBase64Encoded: false,
    rawBody: undefined,
    requestContext: { http: { method: 'POST', path: '/' } },
    userWorkspaceId: null,
  }) as never;

const connection = (ids: string[], endCursor?: string) => ({
  edges: ids.map((id) => ({ node: { id } })),
  pageInfo: { hasNextPage: endCursor !== undefined, endCursor },
});

describe('select all call summaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('CALL_RECORDER_SUMMARY_ENABLED', 'true');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('counts the matching calendar events without queueing', async () => {
    queryMock.mockResolvedValueOnce({ calendarEvents: { totalCount: 42 } });

    await expect(
      generateCallRecordingSummariesHandler(
        buildRoutePayload({ calendarEventFilter: FILTER, countOnly: true }),
      ),
    ).resolves.toEqual({ outcome: 'counted', calendarEventCount: 42 });
    expect(enqueueJobsMock).not.toHaveBeenCalled();
  });

  it('queues the first page for a select all selection', async () => {
    queryMock.mockResolvedValueOnce({ calendarEvents: { totalCount: 42 } });

    await expect(
      generateCallRecordingSummariesHandler(
        buildRoutePayload({ calendarEventFilter: FILTER }),
      ),
    ).resolves.toEqual({ outcome: 'queued', calendarEventCount: 42 });
    expect(enqueueJobsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        logicFunctionUniversalIdentifier:
          GENERATE_CALL_RECORDING_SUMMARIES_PAGE_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
        payloads: [{ calendarEventFilter: FILTER }],
      }),
    );
  });

  it('queues one summary job per recording and continues to the next page', async () => {
    queryMock
      .mockResolvedValueOnce({
        calendarEvents: connection(['event-1', 'event-2'], 'cursor-1'),
      })
      .mockResolvedValueOnce({
        callRecordings: connection(['recording-1', 'recording-2']),
      });

    await generateCallRecordingSummariesPageHandler({
      calendarEventFilter: FILTER,
    });

    expect(enqueueJobsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        logicFunctionUniversalIdentifier:
          REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
        payloads: [
          { callRecordingId: 'recording-1' },
          { callRecordingId: 'recording-2' },
        ],
      }),
    );
    expect(enqueueJobsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        logicFunctionUniversalIdentifier:
          GENERATE_CALL_RECORDING_SUMMARIES_PAGE_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
        payloads: [{ calendarEventFilter: FILTER, after: 'cursor-1' }],
      }),
    );
  });
});
