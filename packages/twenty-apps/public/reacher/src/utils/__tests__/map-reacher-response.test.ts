import { describe, expect, it } from 'vitest';

import {
  CATCH_ALL_RESPONSE,
  DISABLED_MAILBOX_RESPONSE,
  INVALID_SYNTAX_RESPONSE,
  ROLE_ACCOUNT_RESPONSE,
  SAFE_RESPONSE,
  UNKNOWN_RESPONSE,
} from 'src/utils/__tests__/reacher-fixtures';
import { buildVerificationPatch } from 'src/utils/build-verification-patch';
import { mapReacherResponse } from 'src/utils/map-reacher-response';

const CHECKED_AT = '2026-12-10T12:00:00.000Z';

const map = (response: typeof SAFE_RESPONSE, email = 'jane@acme.com') =>
  mapReacherResponse({ response, email, apiVersion: 'v1', checkedAt: CHECKED_AT });

describe('mapReacherResponse', () => {
  it('maps a deliverable mailbox to SAFE', () => {
    expect(map(SAFE_RESPONSE)).toMatchObject({
      status: 'SAFE',
      reason: 'Mailbox accepts mail',
      checkedEmail: 'jane@acme.com',
      checkedAt: CHECKED_AT,
      isCatchAll: false,
      isDisposable: false,
      isRoleAccount: false,
    });
  });

  it('flags catch-all domains as risky', () => {
    expect(map(CATCH_ALL_RESPONSE)).toMatchObject({
      status: 'RISKY',
      reason: 'Catch-all domain',
      isCatchAll: true,
    });
  });

  it('flags role accounts as risky', () => {
    expect(map(ROLE_ACCOUNT_RESPONSE)).toMatchObject({
      status: 'RISKY',
      reason: 'Role account',
      isRoleAccount: true,
    });
  });

  it('suggests a correction for invalid syntax without blaming the mail server', () => {
    expect(map(INVALID_SYNTAX_RESPONSE).reason).toBe(
      'Invalid syntax. Did you mean jane@gmail.com?; Domain does not accept mail',
    );
  });

  it('explains disabled mailboxes', () => {
    expect(map(DISABLED_MAILBOX_RESPONSE)).toMatchObject({
      status: 'INVALID',
      reason: 'Mailbox disabled',
    });
  });

  it('keeps Reacher unknown verdicts distinct from errors', () => {
    expect(map(UNKNOWN_RESPONSE)).toMatchObject({
      status: 'UNKNOWN',
      reason: 'Could not connect to the mail server',
    });
  });

  it('drops breach data and keeps the rest of the response as details', () => {
    const { details } = map(SAFE_RESPONSE);

    expect(details).toMatchObject({
      is_reachable: 'safe',
      apiVersion: 'v1',
      checkedAt: CHECKED_AT,
      mx: { accepts_mail: true },
    });
    expect(details?.misc).not.toHaveProperty('haveibeenpwned');
  });

  it('builds a record patch with every verification field', () => {
    expect(buildVerificationPatch(map(CATCH_ALL_RESPONSE))).toEqual({
      reacherStatus: 'RISKY',
      reacherReason: 'Catch-all domain',
      reacherDetails: expect.any(Object),
      reacherCheckedEmail: 'jane@acme.com',
      reacherLastCheckedAt: CHECKED_AT,
      reacherIsCatchAll: true,
      reacherIsDisposable: false,
      reacherIsRoleAccount: false,
    });
  });
});
