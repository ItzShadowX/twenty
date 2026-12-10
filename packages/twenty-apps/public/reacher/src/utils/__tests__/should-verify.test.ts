import { describe, expect, it } from 'vitest';

import { DAY_MS, shouldVerify } from 'src/utils/should-verify';

const NOW = Date.parse('2026-12-10T12:00:00.000Z');
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS).toISOString();

const verified = {
  reacherStatus: 'SAFE' as const,
  reacherCheckedEmail: 'Jane@Acme.com',
  reacherLastCheckedAt: daysAgo(3),
};

const decide = (overrides: Partial<Parameters<typeof shouldVerify>[0]>) =>
  shouldVerify({
    record: verified,
    email: 'jane@acme.com',
    freshnessDays: 30,
    now: NOW,
    ...overrides,
  });

describe('shouldVerify', () => {
  it('skips records without an email', () => {
    expect(decide({ email: '' })).toEqual({ shouldVerify: false, reason: 'no-email' });
  });

  it('skips a fresh result for the same address, ignoring case', () => {
    expect(decide({})).toEqual({ shouldVerify: false, reason: 'fresh' });
  });

  it('verifies when the address changed', () => {
    expect(decide({ email: 'john@acme.com' })).toEqual({ shouldVerify: true });
  });

  it('verifies once the result is older than the freshness window', () => {
    expect(
      decide({ record: { ...verified, reacherLastCheckedAt: daysAgo(31) } }),
    ).toEqual({ shouldVerify: true });
  });

  it.each(['ERROR', 'PENDING', null] as const)(
    'verifies again when the status is %s',
    (reacherStatus) => {
      expect(decide({ record: { ...verified, reacherStatus } })).toEqual({
        shouldVerify: true,
      });
    },
  );

  it('verifies when forced, even with a fresh result', () => {
    expect(decide({ force: true })).toEqual({ shouldVerify: true });
  });

  it('verifies records that were never checked', () => {
    expect(decide({ record: null })).toEqual({ shouldVerify: true });
  });

  it('never treats a result as fresh when freshness is 0 days', () => {
    expect(decide({ freshnessDays: 0 })).toEqual({ shouldVerify: true });
  });
});
