import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as TargetRegistryModule from 'src/utils/target-registry';

vi.mock('src/utils/record-client', () => ({
  getRecord: vi.fn(),
  updateRecord: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('src/utils/target-registry', async (importOriginal) => {
  const original =
    await importOriginal<typeof TargetRegistryModule>();

  return {
    ...original,
    findEnabledTarget: vi.fn().mockResolvedValue(original.PERSON_TARGET),
  };
});

vi.mock('src/utils/verification-store', () => ({
  getAuthPausedUntil: vi.fn().mockResolvedValue(null),
  getCachedVerification: vi.fn().mockResolvedValue(null),
  msUntilNextUtcDay: vi.fn().mockReturnValue(3_600_000),
  pauseAfterAuthFailure: vi.fn().mockResolvedValue(undefined),
  reserveDailyBudget: vi.fn().mockResolvedValue(true),
  setCachedVerification: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('src/utils/reacher-client', () => ({
  checkEmailWithReacher: vi.fn(),
}));

import { type VerificationRecord } from 'src/types/verification.types';
import {
  DISABLED_MAILBOX_RESPONSE,
  SAFE_RESPONSE,
} from 'src/utils/__tests__/reacher-fixtures';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import { checkEmailWithReacher } from 'src/utils/reacher-client';
import { ReacherRequestError } from 'src/utils/reacher-request-error';
import { getRecord, updateRecord } from 'src/utils/record-client';
import { findEnabledTarget } from 'src/utils/target-registry';
import {
  getAuthPausedUntil,
  getCachedVerification,
  pauseAfterAuthFailure,
  reserveDailyBudget,
  setCachedVerification,
} from 'src/utils/verification-store';
import { verifyRecordEmail } from 'src/utils/verify-record-email';

const NOW = Date.parse('2026-12-10T12:00:00.000Z');

const person = (overrides: Partial<VerificationRecord> = {}): VerificationRecord => ({
  id: 'p1',
  emails: { primaryEmail: 'jane@acme.com', additionalEmails: [] },
  reacherStatus: 'PENDING',
  reacherCheckedEmail: null,
  reacherLastCheckedAt: null,
  ...overrides,
});

const run = (canRetry = true) =>
  verifyRecordEmail({
    payload: { objectNameSingular: 'person', recordId: 'p1', emails: ['jane@acme.com'] },
    config: DEFAULT_REACHER_CONFIG,
    canRetry,
    now: () => NOW,
  });

const lastPatch = () => vi.mocked(updateRecord).mock.lastCall?.[0].data;

describe('verifyRecordEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getRecord).mockResolvedValue(person());
    vi.mocked(checkEmailWithReacher).mockResolvedValue(SAFE_RESPONSE);
  });

  it('verifies the email, caches the result and writes it on the record', async () => {
    await expect(run()).resolves.toEqual({
      outcome: 'verified',
      status: 'SAFE',
      fromCache: false,
    });

    expect(checkEmailWithReacher).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'jane@acme.com' }),
    );
    expect(setCachedVerification).toHaveBeenCalled();
    expect(lastPatch()).toMatchObject({
      reacherStatus: 'SAFE',
      reacherCheckedEmail: 'jane@acme.com',
      reacherLastCheckedAt: '2026-12-10T12:00:00.000Z',
    });
  });

  it('checks every address and saves the worst result', async () => {
    vi.mocked(getRecord).mockResolvedValue(
      person({
        emails: { primaryEmail: 'jane@acme.com', additionalEmails: ['old@acme.com'] },
      }),
    );
    vi.mocked(checkEmailWithReacher)
      .mockResolvedValueOnce(SAFE_RESPONSE)
      .mockResolvedValueOnce(DISABLED_MAILBOX_RESPONSE);

    await expect(run()).resolves.toMatchObject({
      outcome: 'verified',
      status: 'INVALID',
    });
    expect(vi.mocked(checkEmailWithReacher).mock.calls.map(([input]) => input.email)).toEqual([
      'jane@acme.com',
      'old@acme.com',
    ]);
    expect(lastPatch()).toMatchObject({
      reacherStatus: 'INVALID',
      reacherReason: expect.stringMatching(/^old@acme\.com: /),
      reacherCheckedEmail: 'jane@acme.com, old@acme.com',
    });
  });

  it('reuses a cached result without calling Reacher', async () => {
    vi.mocked(getCachedVerification).mockResolvedValueOnce({
      status: 'INVALID',
      reason: 'Mailbox does not exist',
      details: null,
      checkedEmail: 'jane@acme.com',
      checkedAt: '2026-12-01T00:00:00.000Z',
      isCatchAll: false,
      isDisposable: false,
      isRoleAccount: false,
    });

    await expect(run()).resolves.toEqual({
      outcome: 'verified',
      status: 'INVALID',
      fromCache: true,
    });
    expect(checkEmailWithReacher).not.toHaveBeenCalled();
    expect(reserveDailyBudget).not.toHaveBeenCalled();
  });

  it('does not save a result when the email changed during the check', async () => {
    vi.mocked(getRecord)
      .mockResolvedValueOnce(person())
      .mockResolvedValueOnce(
        person({ emails: { primaryEmail: 'new@acme.com' } }),
      );

    await expect(run()).resolves.toEqual({
      outcome: 'skipped',
      reason: 'email-changed',
    });
    expect(updateRecord).not.toHaveBeenCalled();
    expect(setCachedVerification).toHaveBeenCalled();
  });

  it('verifies the current email when it differs from the queued one', async () => {
    vi.mocked(getRecord).mockResolvedValue(
      person({ emails: { primaryEmail: 'New@Acme.com' } }),
    );

    await run();

    expect(checkEmailWithReacher).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'new@acme.com' }),
    );
  });

  it('hands rate limits back to the queue while retries are left', async () => {
    vi.mocked(checkEmailWithReacher).mockRejectedValueOnce(
      new ReacherRequestError({ kind: 'rate-limit', status: 429, message: 'slow down' }),
    );

    await expect(run(true)).rejects.toBeInstanceOf(ReacherRequestError);
    expect(updateRecord).not.toHaveBeenCalled();
  });

  it('saves an ERROR once retries are used up', async () => {
    vi.mocked(checkEmailWithReacher).mockRejectedValueOnce(
      new ReacherRequestError({ kind: 'transient', status: 503, message: 'Reacher is unavailable (503).' }),
    );

    await expect(run(false)).resolves.toEqual({
      outcome: 'failed',
      status: 'ERROR',
      reason: 'Reacher is unavailable (503).',
    });
    expect(lastPatch()).toMatchObject({
      reacherStatus: 'ERROR',
      reacherReason: 'Reacher is unavailable (503).',
    });
  });

  it('pauses verification after Reacher rejects the secret', async () => {
    vi.mocked(checkEmailWithReacher).mockRejectedValueOnce(
      new ReacherRequestError({ kind: 'auth', status: 401, message: 'bad secret' }),
    );

    await run(true);

    expect(pauseAfterAuthFailure).toHaveBeenCalled();
    expect(lastPatch()).toMatchObject({ reacherStatus: 'ERROR' });
  });

  it('fails fast without calling Reacher while paused', async () => {
    vi.mocked(getAuthPausedUntil).mockResolvedValueOnce(NOW + 1000);

    await expect(run()).resolves.toMatchObject({ outcome: 'failed' });
    expect(checkEmailWithReacher).not.toHaveBeenCalled();
  });

  it('leaves the record pending when the daily limit is reached', async () => {
    vi.mocked(reserveDailyBudget).mockResolvedValueOnce(false);

    await expect(run()).resolves.toEqual({
      outcome: 'deferred',
      reason: 'daily-limit',
      delayMs: 3_600_000,
    });
    expect(checkEmailWithReacher).not.toHaveBeenCalled();
    expect(lastPatch()).toMatchObject({ reacherStatus: 'PENDING' });
  });

  it('clears a pending status when the email was removed', async () => {
    vi.mocked(getRecord).mockResolvedValue(person({ emails: { primaryEmail: '' } }));

    await expect(run()).resolves.toEqual({ outcome: 'skipped', reason: 'no-email' });
    expect(lastPatch()).toMatchObject({ reacherStatus: null });
  });

  it('skips records that no longer exist', async () => {
    vi.mocked(getRecord).mockResolvedValue(null);

    await expect(run()).resolves.toEqual({
      outcome: 'skipped',
      reason: 'record-not-found',
    });
  });

  it('skips objects whose verification was turned off', async () => {
    vi.mocked(findEnabledTarget).mockResolvedValueOnce(null);

    await expect(run()).resolves.toEqual({
      outcome: 'skipped',
      reason: 'target-disabled',
    });
    expect(getRecord).not.toHaveBeenCalled();
  });
});
