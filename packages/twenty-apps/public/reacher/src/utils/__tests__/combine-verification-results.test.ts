import { describe, expect, it } from 'vitest';

import { type VerificationResult } from 'src/types/verification.types';
import { combineVerificationResults } from 'src/utils/combine-verification-results';

const result = (overrides: Partial<VerificationResult>): VerificationResult => ({
  status: 'SAFE',
  reason: 'Mailbox accepts mail',
  details: null,
  checkedEmail: 'jane@acme.com',
  checkedAt: '2026-12-10T12:00:00.000Z',
  isCatchAll: false,
  isDisposable: false,
  isRoleAccount: false,
  ...overrides,
});

describe('combineVerificationResults', () => {
  it('keeps a single result as it is', () => {
    expect(combineVerificationResults([result({})])).toMatchObject({
      status: 'SAFE',
      reason: 'Mailbox accepts mail',
      checkedEmail: 'jane@acme.com',
    });
  });

  it('reports all safe addresses together', () => {
    expect(
      combineVerificationResults([
        result({}),
        result({ checkedEmail: 'jane@home.com' }),
      ]).reason,
    ).toBe('All 2 addresses accept mail');
  });

  it('lets an error win so the record is retried', () => {
    expect(
      combineVerificationResults([
        result({ status: 'INVALID', reason: 'Mailbox disabled' }),
        result({ checkedEmail: 'jane@home.com', status: 'ERROR', reason: 'Timeout' }),
      ]),
    ).toMatchObject({
      status: 'ERROR',
      reason: 'jane@acme.com: Mailbox disabled; jane@home.com: Timeout',
    });
  });

  it('keeps the oldest check time and flags any risky address', () => {
    expect(
      combineVerificationResults([
        result({ checkedAt: '2026-12-10T12:00:00.000Z' }),
        result({
          checkedEmail: 'info@acme.com',
          checkedAt: '2026-11-01T00:00:00.000Z',
          isRoleAccount: true,
          isCatchAll: null,
        }),
      ]),
    ).toMatchObject({
      checkedAt: '2026-11-01T00:00:00.000Z',
      isRoleAccount: true,
      isCatchAll: false,
      isDisposable: false,
    });
  });
});
