import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
const enqueueJobs = vi.fn();

vi.mock('twenty-client-sdk/rest', () => ({
  RestApiClient: class {
    post = post;
  },
}));

vi.mock('twenty-sdk/logic-function', () => ({
  enqueueJobs: (...args: unknown[]) => enqueueJobs(...args),
}));

vi.mock('src/logic-functions/handlers/enrich-people', () => ({
  enrichPeopleCore: vi.fn(async ({ input }) => ({
    success: true,
    total: input.records.length,
    matched: input.records.length,
    notFound: 0,
    skipped: 0,
    errored: 0,
    results: [],
  })),
}));

vi.mock('src/logic-functions/handlers/enrich-companies', () => ({
  enrichCompaniesCore: vi.fn(),
}));

import {
  enrichSelectionPage,
  startSelectionEnrichment,
} from 'src/logic-functions/handlers/enrich-selection';
import { enrichPeopleCore } from 'src/logic-functions/handlers/enrich-people';

const connection = (ids: string[], endCursor?: string) => ({
  data: {
    people: {
      totalCount: 250,
      edges: ids.map((id) => ({ node: { id } })),
      pageInfo: { hasNextPage: endCursor !== undefined, endCursor },
    },
  },
});

describe('startSelectionEnrichment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('only counts when asked to', async () => {
    post.mockResolvedValueOnce(connection([]));

    await expect(
      startSelectionEnrichment({
        objectName: 'person',
        filter: { name: {} },
        countOnly: true,
      }),
    ).resolves.toEqual({ success: true, count: 250 });
    expect(enqueueJobs).not.toHaveBeenCalled();
  });

  it('queues the first page job', async () => {
    post.mockResolvedValueOnce(connection([]));

    await expect(
      startSelectionEnrichment({
        objectName: 'person',
        filter: { name: {} },
        countOnly: false,
      }),
    ).resolves.toMatchObject({ success: true, queued: 250 });
    expect(enqueueJobs.mock.calls[0][0].payloads).toEqual([
      { objectName: 'person', filter: { name: {} } },
    ]);
  });
});

describe('enrichSelectionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enriches the page and queues the next one', async () => {
    post.mockResolvedValueOnce(connection(['p1', 'p2'], 'cursor-1'));

    await enrichSelectionPage({ objectName: 'person', filter: {} });

    expect(vi.mocked(enrichPeopleCore).mock.calls[0][0].input.records).toEqual(
      ['p1', 'p2'],
    );
    expect(enqueueJobs.mock.calls[0][0].payloads).toEqual([
      { objectName: 'person', filter: {}, after: 'cursor-1' },
    ]);
  });

  it('stops on the last page', async () => {
    post.mockResolvedValueOnce(connection(['p3']));

    await enrichSelectionPage({
      objectName: 'person',
      filter: {},
      after: 'cursor-1',
    });

    expect(post.mock.calls[0][1].variables.after).toBe('cursor-1');
    expect(enqueueJobs).not.toHaveBeenCalled();
  });
});
