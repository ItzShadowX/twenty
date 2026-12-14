import { type UpgradeStepKind } from 'src/engine/core-modules/upgrade/services/upgrade-sequence-reader.service';
import {
  findSkippedUpgradeSteps,
  type LatestUpgradeMigrationRecord,
} from 'src/engine/core-modules/upgrade/utils/find-skipped-upgrade-steps.util';

const SEQUENCE: Array<{ name: string; kind: UpgradeStepKind }> = [
  { name: 'fast-a', kind: 'fast-instance' },
  { name: 'fast-b', kind: 'fast-instance' },
  { name: 'slow-c', kind: 'slow-instance' },
  { name: 'workspace-d', kind: 'workspace' },
  { name: 'workspace-e', kind: 'workspace' },
  { name: 'fast-f', kind: 'fast-instance' },
  { name: 'workspace-g', kind: 'workspace' },
];

const WORKSPACE_ID = 'workspace-1';

const completed = (
  name: string,
  workspaceId: string | null = null,
): LatestUpgradeMigrationRecord => ({
  name,
  workspaceId,
  status: 'completed',
  isInitial: false,
});

describe('findSkippedUpgradeSteps', () => {
  it('returns nothing when every step up to the cursor completed', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('fast-a'),
          completed('fast-b'),
          completed('slow-c'),
          completed('fast-f'),
          completed('workspace-d', WORKSPACE_ID),
          completed('workspace-e', WORKSPACE_ID),
          completed('workspace-g', WORKSPACE_ID),
        ],
      }),
    ).toEqual([]);
  });

  it('flags an instance step inserted before the last executed one', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('fast-a'),
          completed('slow-c'),
          completed('fast-f'),
        ],
      }),
    ).toEqual([
      {
        name: 'fast-b',
        kind: 'fast-instance',
        workspaceId: null,
        reason: 'missing',
      },
    ]);
  });

  it('flags an instance step between the last instance record and the workspace cursor', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('fast-a'),
          completed('fast-b'),
          completed('workspace-e', WORKSPACE_ID),
        ],
      }),
    ).toEqual([
      {
        name: 'slow-c',
        kind: 'slow-instance',
        workspaceId: null,
        reason: 'missing',
      },
    ]);
  });

  it('flags a skipped workspace step for the affected workspace', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('workspace-d', WORKSPACE_ID),
          completed('workspace-g', WORKSPACE_ID),
        ],
      }),
    ).toEqual([
      {
        name: 'workspace-e',
        kind: 'workspace',
        workspaceId: WORKSPACE_ID,
        reason: 'missing',
      },
    ]);
  });

  it('flags an earlier step whose latest attempt failed', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('fast-a'),
          { ...completed('fast-b'), status: 'failed' },
          completed('slow-c'),
        ],
      }),
    ).toEqual([
      {
        name: 'fast-b',
        kind: 'fast-instance',
        workspaceId: null,
        reason: 'failed',
      },
    ]);
  });

  it('does not flag a failure at the cursor itself', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('fast-a'),
          { ...completed('fast-b'), status: 'failed' },
        ],
      }),
    ).toEqual([]);
  });

  it('ignores steps before a workspace activation marker', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          { ...completed('workspace-e', WORKSPACE_ID), isInitial: true },
          completed('workspace-g', WORKSPACE_ID),
        ],
      }),
    ).toEqual([]);
  });

  it('ignores records from versions outside the sequence', () => {
    expect(
      findSkippedUpgradeSteps({
        sequence: SEQUENCE,
        latestRecords: [
          completed('1.0.0_LegacyCommand_1'),
          completed('fast-a'),
        ],
      }),
    ).toEqual([]);
  });
});
