import { describe, expect, it } from 'vitest';

import { selectChangedRecordCandidates } from 'src/logic-functions/handlers/sweep-handlers';
import {
  type VerificationRecord,
  type VerificationTarget,
} from 'src/types/verification.types';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import { buildSweepFilter } from 'src/utils/record-filters';

const LEAD_TARGET: VerificationTarget = {
  objectNameSingular: 'lead',
  objectNamePlural: 'leads',
  objectMetadataId: 'object-1',
  labelPlural: 'Leads',
  emailFieldName: 'workEmail',
  isBuiltIn: false,
  isEnabled: true,
  provisionedFieldIds: [],
};

const SINCE = '2026-12-10T12:00:00.000Z';

const lead = (overrides: Partial<VerificationRecord>): VerificationRecord => ({
  id: 'l1',
  workEmail: { primaryEmail: 'jane@acme.com' },
  createdAt: '2026-01-01T00:00:00.000Z',
  reacherStatus: 'SAFE',
  reacherCheckedEmail: 'jane@acme.com',
  ...overrides,
});

const select = (
  record: VerificationRecord,
  config: Partial<typeof DEFAULT_REACHER_CONFIG> = {},
) =>
  selectChangedRecordCandidates({
    records: [record],
    target: LEAD_TARGET,
    config: {
      ...DEFAULT_REACHER_CONFIG,
      verifyOnCreate: true,
      verifyOnEmailChange: true,
      ...config,
    },
    since: SINCE,
  }).map((candidate) => candidate.recordId);

describe('selectChangedRecordCandidates', () => {
  const newRecord = lead({
    createdAt: '2026-12-10T12:01:00.000Z',
    reacherStatus: null,
    reacherCheckedEmail: null,
  });
  const changedEmail = lead({ workEmail: { primaryEmail: 'new@acme.com' } });

  it('queues new records only when verify on create is on', () => {
    expect(select(newRecord)).toEqual(['l1']);
    expect(select(newRecord, { verifyOnCreate: false })).toEqual([]);
  });

  it('queues changed emails only when verify on change is on', () => {
    expect(select(changedEmail)).toEqual(['l1']);
    expect(select(changedEmail, { verifyOnEmailChange: false })).toEqual([]);
  });

  it('queues a record when an additional address is added', () => {
    const withAdditional = {
      primaryEmail: 'jane@acme.com',
      additionalEmails: ['jane@home.com'],
    };

    expect(select(lead({ workEmail: withAdditional }))).toEqual(['l1']);
    expect(
      select(
        lead({
          workEmail: withAdditional,
          reacherCheckedEmail: 'jane@acme.com, jane@home.com',
        }),
      ),
    ).toEqual([]);
  });

  it('ignores email fields other than the verified one', () => {
    expect(
      select(lead({ personalEmail: { primaryEmail: 'jane@home.com' } })),
    ).toEqual([]);
  });

  it('ignores edits that did not touch the email', () => {
    expect(select(lead({ workEmail: { primaryEmail: 'JANE@acme.com ' } }))).toEqual([]);
  });

  it('leaves old records that were never checked to the backfill', () => {
    expect(select(lead({ reacherStatus: null, reacherCheckedEmail: null }))).toEqual([]);
  });

  it('ignores records already waiting or without an email', () => {
    expect(select({ ...changedEmail, reacherStatus: 'PENDING' })).toEqual([]);
    expect(select(lead({ workEmail: { primaryEmail: '' } }))).toEqual([]);
  });
});

describe('buildSweepFilter', () => {
  const base = {
    target: LEAD_TARGET,
    stalePendingBefore: '2026-12-10T11:00:00.000Z',
    errorRetryBefore: '2026-12-09T12:00:00.000Z',
  };

  it('retries stuck and failed records, and re-checks old results', () => {
    expect(
      buildSweepFilter({
        ...base,
        reverifyBefore: '2026-09-11T12:00:00.000Z',
        includeNeverChecked: false,
      }),
    ).toBe(
      'and(workEmail.primaryEmail[neq]:"",or(' +
        'and(reacherStatus[eq]:PENDING,updatedAt[lt]:"2026-12-10T11:00:00.000Z"),' +
        'and(reacherStatus[eq]:ERROR,reacherLastCheckedAt[lt]:"2026-12-09T12:00:00.000Z"),' +
        'and(reacherStatus[in]:["SAFE","RISKY","INVALID","UNKNOWN"],reacherLastCheckedAt[lt]:"2026-09-11T12:00:00.000Z")))',
    );
  });

  it('adds never checked records only when backfill is on', () => {
    expect(buildSweepFilter({ ...base, includeNeverChecked: true })).toContain(
      'reacherStatus[is]:NULL',
    );
    expect(buildSweepFilter({ ...base, includeNeverChecked: false })).not.toContain(
      '[is]:NULL',
    );
  });
});
