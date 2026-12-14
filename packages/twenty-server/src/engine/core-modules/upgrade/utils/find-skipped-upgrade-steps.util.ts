import { isDefined } from 'twenty-shared/utils';

import { type UpgradeStepKind } from 'src/engine/core-modules/upgrade/services/upgrade-sequence-reader.service';
import { type UpgradeMigrationStatus } from 'src/engine/core-modules/upgrade/upgrade-migration.entity';

export type LatestUpgradeMigrationRecord = {
  name: string;
  workspaceId: string | null;
  status: UpgradeMigrationStatus;
  isInitial: boolean;
};

export type SkippedUpgradeStep = {
  name: string;
  kind: UpgradeStepKind;
  workspaceId: string | null;
  reason: 'missing' | 'failed';
};

type IndexedRecord = LatestUpgradeMigrationRecord & { index: number };

const isInstanceKind = (kind: UpgradeStepKind) => kind !== 'workspace';

// The upgrade runner resumes after its last recorded step, so a step that
// sorts before that point and has no completed record was silently skipped.
export const findSkippedUpgradeSteps = ({
  sequence,
  latestRecords,
}: {
  sequence: ReadonlyArray<{ name: string; kind: UpgradeStepKind }>;
  latestRecords: LatestUpgradeMigrationRecord[];
}): SkippedUpgradeStep[] => {
  const indexByName = new Map(
    sequence.map((step, index) => [step.name, index]),
  );
  const recordsByScope = new Map<string | null, Map<number, IndexedRecord>>();

  for (const record of latestRecords) {
    const index = indexByName.get(record.name);

    if (!isDefined(index)) {
      continue;
    }

    const scopeRecords = recordsByScope.get(record.workspaceId) ?? new Map();

    scopeRecords.set(index, { ...record, index });
    recordsByScope.set(record.workspaceId, scopeRecords);
  }

  // A workspace step only runs once every instance step before it has run, so
  // workspace progress also bounds the instance steps that should have run.
  const furthestExecutedIndex = Math.max(
    -1,
    ...[...recordsByScope.values()].flatMap((scopeRecords) =>
      [...scopeRecords.values()]
        .filter((record) => !record.isInitial)
        .map((record) => record.index),
    ),
  );

  const skippedSteps: SkippedUpgradeStep[] = [];

  for (const [workspaceId, scopeRecords] of recordsByScope) {
    const isInstanceScope = workspaceId === null;
    const records = [...scopeRecords.values()];
    const executedIndexes = records
      .filter(
        (record) =>
          !record.isInitial &&
          isInstanceKind(sequence[record.index].kind) === isInstanceScope,
      )
      .map((record) => record.index);

    if (executedIndexes.length === 0) {
      continue;
    }

    const initialIndexes = records
      .filter((record) => record.isInitial)
      .map((record) => record.index);

    const lowerBound =
      initialIndexes.length > 0
        ? Math.max(...initialIndexes) + 1
        : Math.min(...records.map((record) => record.index));
    const upperBound = isInstanceScope
      ? furthestExecutedIndex
      : Math.max(...executedIndexes);

    for (let index = lowerBound; index < upperBound; index++) {
      const step = sequence[index];

      if (isInstanceKind(step.kind) !== isInstanceScope) {
        continue;
      }

      const record = scopeRecords.get(index);

      if (isDefined(record) && record.status === 'completed') {
        continue;
      }

      skippedSteps.push({
        name: step.name,
        kind: step.kind,
        workspaceId,
        reason: isDefined(record) ? 'failed' : 'missing',
      });
    }
  }

  return skippedSteps;
};
