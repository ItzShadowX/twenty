import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as EnqueueVerificationsModule from 'src/utils/enqueue-verifications';
import type * as RecordClientModule from 'src/utils/record-client';
import type * as SelectionFilterModule from 'src/utils/selection-filter';
import { enqueueJobs } from 'twenty-sdk/logic-function';

vi.mock('src/utils/enqueue-verifications', async (importOriginal) => ({
  ...(await importOriginal<typeof EnqueueVerificationsModule>()),
  enqueueVerifications: vi.fn(async ({ candidates }) => ({
    queued: candidates.filter(
      (candidate: { emails: string[] }) => candidate.emails.length > 0,
    ).length,
    skipped: candidates.filter(
      (candidate: { emails: string[] }) => candidate.emails.length === 0,
    ).length,
  })),
}));

vi.mock('twenty-sdk/logic-function', () => ({ enqueueJobs: vi.fn() }));

vi.mock('src/utils/selection-filter', async (importOriginal) => ({
  ...(await importOriginal<typeof SelectionFilterModule>()),
  countRecordsMatching: vi.fn(),
}));

vi.mock('src/utils/record-client', async (importOriginal) => ({
  ...(await importOriginal<typeof RecordClientModule>()),
  findRecords: vi.fn(),
}));

import { verifyRecords } from 'src/logic-functions/handlers/verify-records-handler';
import { enqueueVerifications } from 'src/utils/enqueue-verifications';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import { findRecords } from 'src/utils/record-client';
import { countRecordsMatching } from 'src/utils/selection-filter';
import { PERSON_TARGET } from 'src/utils/target-registry';

const run = (input: Record<string, unknown>, enabled = true) =>
  verifyRecords({
    input,
    config: DEFAULT_REACHER_CONFIG,
    findTarget: async () => (enabled ? PERSON_TARGET : null),
  });

describe('verifyRecords', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(findRecords).mockResolvedValue([
      { id: 'p1', emails: { primaryEmail: 'jane@acme.com' } },
      { id: 'p2', emails: { primaryEmail: '' } },
    ]);
  });

  it('rejects malformed input', async () => {
    await expect(run({ objectNameSingular: 'person' })).resolves.toMatchObject({
      success: false,
      status: 400,
    });
    await expect(
      run({ objectNameSingular: 'person', recordIds: ['p1', 3] }),
    ).resolves.toMatchObject({ success: false, status: 400 });
  });

  it('hands a large hand-picked selection to the page job', async () => {
    const recordIds = Array.from({ length: 1001 }, (_, index) => `p${index}`);

    await expect(
      run({ objectNameSingular: 'person', recordIds }),
    ).resolves.toMatchObject({ success: true, queued: 1001 });
    expect(findRecords).not.toHaveBeenCalled();
    expect(vi.mocked(enqueueJobs).mock.calls[0][0]).toMatchObject({
      payloads: [
        { objectNameSingular: 'person', filter: { id: { in: recordIds } } },
      ],
    });
  });

  it('counts a select all selection without queueing', async () => {
    vi.mocked(countRecordsMatching).mockResolvedValueOnce(1234);

    await expect(
      run({
        objectNameSingular: 'person',
        recordIds: [],
        selectionFilter: { name: {} },
        countOnly: true,
      }),
    ).resolves.toEqual({ success: true, count: 1234 });
    expect(enqueueJobs).not.toHaveBeenCalled();
  });

  it('hands a select all selection to the page job', async () => {
    vi.mocked(countRecordsMatching).mockResolvedValueOnce(1234);

    await expect(
      run({
        objectNameSingular: 'person',
        recordIds: [],
        selectionFilter: { name: {} },
      }),
    ).resolves.toMatchObject({ success: true, queued: 1234 });
    expect(vi.mocked(enqueueJobs).mock.calls[0][0]).toMatchObject({
      payloads: [
        { objectNameSingular: 'person', filter: { name: {} }, force: true },
      ],
    });
  });

  it('explains that the object is not turned on', async () => {
    await expect(
      run({ objectNameSingular: 'lead', recordIds: ['l1'] }, false),
    ).resolves.toMatchObject({
      success: false,
      message:
        'Email verification is not turned on for lead. Turn it on in Settings > Reacher.',
    });
  });

  it('forces a fresh check and counts missing records as skipped', async () => {
    const result = await run({
      objectNameSingular: 'person',
      recordIds: ['p1', 'p2', 'p3', 'p1'],
    });

    expect(vi.mocked(enqueueVerifications).mock.calls[0][0].force).toBe(true);
    expect(result).toEqual({
      success: true,
      queued: 1,
      skipped: 2,
      message: 'Verifying emails on 1 record. 2 skipped.',
    });
  });

  it('lets callers opt out of forcing', async () => {
    await run({
      objectNameSingular: 'person',
      recordIds: ['p1'],
      force: false,
    });

    expect(vi.mocked(enqueueVerifications).mock.calls[0][0].force).toBe(false);
  });
});
