import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as EnqueueVerificationsModule from 'src/utils/enqueue-verifications';
import type * as RecordClientModule from 'src/utils/record-client';
import type * as TargetRegistryModule from 'src/utils/target-registry';
import type * as VerificationStoreModule from 'src/utils/verification-store';

vi.mock('twenty-sdk/logic-function', () => ({ enqueueJobs: vi.fn() }));

vi.mock('src/utils/enqueue-verifications', async (importOriginal) => ({
  ...(await importOriginal<typeof EnqueueVerificationsModule>()),
  enqueueVerifications: vi.fn(async ({ candidates }) => ({
    queued: candidates.length,
    skipped: 0,
  })),
}));

vi.mock('src/utils/record-client', async (importOriginal) => ({
  ...(await importOriginal<typeof RecordClientModule>()),
  findRecords: vi.fn(),
}));

vi.mock('src/utils/target-registry', async (importOriginal) => {
  const original = await importOriginal<typeof TargetRegistryModule>();

  return {
    ...original,
    getEnabledTargets: vi.fn(async () => [original.PERSON_TARGET]),
  };
});

vi.mock('src/utils/verification-store', async (importOriginal) => ({
  ...(await importOriginal<typeof VerificationStoreModule>()),
  getRemainingDailyBudget: vi.fn(async () => Number.POSITIVE_INFINITY),
}));

import { handleReverifySweep } from 'src/logic-functions/handlers/sweep-handlers';
import { enqueueVerifications } from 'src/utils/enqueue-verifications';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import { findRecords } from 'src/utils/record-client';
import { getRemainingDailyBudget } from 'src/utils/verification-store';
import { type VerificationRecord } from 'src/types/verification.types';

const NOW = Date.parse('2026-12-16T12:00:00.000Z');

const people = (count: number): VerificationRecord[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `p${index}`,
    emails: { primaryEmail: `person${index}@acme.com` },
    reacherStatus: 'PENDING',
  }));

const mockBacklog = (size: number) => {
  let remaining = size;

  vi.mocked(findRecords).mockImplementation(async ({ limit }) => {
    const page = people(Math.min(limit ?? 0, remaining));

    remaining -= page.length;

    return page;
  });
};

const sweep = () =>
  handleReverifySweep({ config: DEFAULT_REACHER_CONFIG, now: NOW });

describe('handleReverifySweep', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queues a backlog larger than one page in a single run', async () => {
    mockBacklog(450);

    await expect(sweep()).resolves.toEqual({
      results: [{ objectNameSingular: 'person', queued: 450, skipped: 0 }],
    });
    expect(findRecords).toHaveBeenCalledTimes(3);
  });

  it('stops at the configured records per sweep', async () => {
    mockBacklog(100_000);

    await expect(sweep()).resolves.toMatchObject({
      results: [{ queued: 2_000 }],
    });

    const { results } = await handleReverifySweep({
      config: { ...DEFAULT_REACHER_CONFIG, recordsPerSweep: 5_000 },
      now: NOW,
    });

    expect(results[0].queued).toBe(5_000);
  });

  it('stops at the remaining hourly allowance', async () => {
    vi.mocked(getRemainingDailyBudget).mockResolvedValueOnce(300);
    mockBacklog(10_000);

    const { results } = await handleReverifySweep({
      config: { ...DEFAULT_REACHER_CONFIG, dailyLimit: 1_000 },
      now: Date.parse('2026-12-16T23:30:00.000Z'),
    });

    expect(results[0].queued).toBe(300);
  });

  it('stops when a page queues nothing', async () => {
    vi.mocked(findRecords).mockResolvedValue(people(200));
    vi.mocked(enqueueVerifications).mockResolvedValue({
      queued: 0,
      skipped: 200,
    });

    await sweep();

    expect(findRecords).toHaveBeenCalledTimes(1);
  });
});
