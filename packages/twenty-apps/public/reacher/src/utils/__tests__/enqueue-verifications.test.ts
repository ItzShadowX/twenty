import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('twenty-sdk/logic-function', () => ({
  enqueueJobs: vi.fn().mockResolvedValue({ enqueued: true, jobs: [] }),
}));

vi.mock('src/utils/record-client', () => ({
  updateRecords: vi.fn().mockResolvedValue(undefined),
}));

import { enqueueJobs } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  buildVerificationJobId,
  enqueueVerifications,
} from 'src/utils/enqueue-verifications';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import { updateRecords } from 'src/utils/record-client';
import { PERSON_TARGET } from 'src/utils/target-registry';

const NOW = Date.parse('2026-12-10T12:00:00.000Z');

describe('enqueueVerifications', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('marks records pending, then queues one paced job per record', async () => {
    const result = await enqueueVerifications({
      target: PERSON_TARGET,
      config: { ...DEFAULT_REACHER_CONFIG, requestsPerMinute: 30 },
      now: NOW,
      candidates: [
        { recordId: 'p1', emails: [' Jane@Acme.com ', 'jane@acme.com'] },
        { recordId: 'p1', emails: ['jane@acme.com'] },
        { recordId: 'p2', emails: [''] },
      ],
    });

    expect(result).toEqual({ queued: 1, skipped: 1 });
    expect(updateRecords).toHaveBeenCalledWith({
      objectNamePlural: 'people',
      recordIds: ['p1'],
      data: { reacherStatus: 'PENDING', reacherReason: 'Waiting for Reacher' },
    });
    expect(enqueueJobs).toHaveBeenCalledWith({
      logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.verifyRecordEmail,
      limiter: { max: 30, durationMs: 60_000 },
      jobs: [
        {
          jobId: expect.stringMatching(/^reacher-person-p1-[0-9a-f]{12}-\d+$/),
          payload: {
            objectNameSingular: 'person',
            recordId: 'p1',
            emails: ['jane@acme.com'],
            force: false,
          },
        },
      ],
    });
    expect(vi.mocked(updateRecords).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(enqueueJobs).mock.invocationCallOrder[0],
    );
  });

  it('skips records whose result for the same address is still fresh', async () => {
    const result = await enqueueVerifications({
      target: PERSON_TARGET,
      config: DEFAULT_REACHER_CONFIG,
      now: NOW,
      candidates: [
        {
          recordId: 'p1',
          emails: ['jane@acme.com'],
          record: {
            id: 'p1',
            reacherStatus: 'SAFE',
            reacherCheckedEmail: 'jane@acme.com',
            reacherLastCheckedAt: new Date(NOW - 1000).toISOString(),
          },
        },
      ],
    });

    expect(result).toEqual({ queued: 0, skipped: 1 });
    expect(enqueueJobs).not.toHaveBeenCalled();
    expect(updateRecords).not.toHaveBeenCalled();
  });

  it('splits large batches into calls of 200 jobs', async () => {
    await enqueueVerifications({
      target: PERSON_TARGET,
      config: DEFAULT_REACHER_CONFIG,
      now: NOW,
      candidates: Array.from({ length: 450 }, (_, index) => ({
        recordId: `p${index}`,
        emails: [`person${index}@acme.com`],
      })),
    });

    expect(
      vi.mocked(enqueueJobs).mock.calls.map(([input]) => input.jobs?.length),
    ).toEqual([200, 200, 50]);
  });
});

describe('buildVerificationJobId', () => {
  const build = (overrides: { force?: boolean; now?: number } = {}) =>
    buildVerificationJobId({
      objectNameSingular: 'person',
      recordId: 'p1',
      emails: ['jane@acme.com'],
      force: false,
      now: NOW,
      ...overrides,
    });

  it('shares one id for automatic triggers within ten minutes', () => {
    expect(build({ now: NOW + 60_000 })).toBe(build());
    expect(build({ now: NOW + 11 * 60_000 })).not.toBe(build());
  });

  it('gives every manual request its own id', () => {
    expect(build({ force: true })).not.toBe(build({ force: true, now: NOW + 1 }));
  });

  it('only uses characters the queue accepts', () => {
    expect(build()).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
  });
});
