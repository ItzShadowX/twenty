import { isNonEmptyString } from '@sniptt/guards';
import { enqueueJobs } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  type ReacherConfig,
  type VerificationRecord,
  type VerificationTarget,
} from 'src/types/verification.types';
import {
  enqueueVerifications,
  MAX_JOBS_PER_ENQUEUE,
  type VerificationCandidate,
} from 'src/utils/enqueue-verifications';
import { getReacherConfig } from 'src/utils/get-reacher-config';
import {
  normalizeEmail,
  readEmailAddresses,
  toEmailFingerprint,
} from 'src/utils/normalize-email';
import { findRecords, findRecordsPage } from 'src/utils/record-client';
import {
  buildChangedSinceFilter,
  buildSweepFilter,
  CHANGED_SINCE_ORDER_BY,
  SWEEP_ORDER_BY,
} from 'src/utils/record-filters';
import { DAY_MS } from 'src/utils/should-verify';
import { getSweepCursor, setSweepCursor } from 'src/utils/sweep-cursor';
import {
  getCustomTargets,
  getEmailFieldNames,
  getEnabledTargets,
} from 'src/utils/target-registry';
import {
  getRemainingDailyBudget,
  msUntilNextUtcDay,
} from 'src/utils/verification-store';

const HOUR_MS = 60 * 60 * 1000;
const CURSOR_OVERLAP_MS = 1000;
// Bounds one run; a target with more changes queues another run.
const CHANGED_RECORD_PAGES_PER_RUN = 10;

type TargetSweepResult = {
  objectNameSingular: string;
  queued: number;
  skipped: number;
};

const toCandidate = (
  record: VerificationRecord,
  target: VerificationTarget,
): VerificationCandidate => ({
  recordId: record.id,
  emails: readEmailAddresses(record, getEmailFieldNames(target)),
  record,
});

// Spreads what is left of today's budget over the remaining hours.
export const getHourlyAllowance = async ({
  config,
  now,
}: {
  config: ReacherConfig;
  now: number;
}): Promise<number> => {
  const remaining = await getRemainingDailyBudget({
    dailyLimit: config.dailyLimit,
    now,
  });

  if (!Number.isFinite(remaining)) {
    return Number.POSITIVE_INFINITY;
  }

  const hoursLeft = Math.max(1, Math.ceil(msUntilNextUtcDay(now) / HOUR_MS));

  return Math.ceil(remaining / hoursLeft);
};

export const handleReverifySweep = async ({
  config = getReacherConfig(),
  now = Date.now(),
}: {
  config?: ReacherConfig;
  now?: number;
} = {}): Promise<{ results: TargetSweepResult[] }> => {
  let allowance = Math.min(
    await getHourlyAllowance({ config, now }),
    config.recordsPerSweep,
  );
  const results: TargetSweepResult[] = [];
  const reverifyAfterDays =
    config.reverifyAfterDays > 0
      ? Math.max(config.reverifyAfterDays, config.freshnessDays)
      : 0;

  for (const target of await getEnabledTargets()) {
    const result = {
      objectNameSingular: target.objectNameSingular,
      queued: 0,
      skipped: 0,
    };
    const filter = buildSweepFilter({
      target,
      stalePendingBefore: new Date(now - HOUR_MS).toISOString(),
      errorRetryBefore: new Date(now - DAY_MS).toISOString(),
      reverifyBefore:
        reverifyAfterDays > 0
          ? new Date(now - reverifyAfterDays * DAY_MS).toISOString()
          : undefined,
      includeNeverChecked: config.backfillEnabled,
    });

    // Queued records are marked PENDING with a fresh updatedAt and leave the
    // filter, so each page re-reads from the start.
    while (allowance > 0) {
      const limit = Math.min(MAX_JOBS_PER_ENQUEUE, allowance);

      const records = await findRecords({
        objectNamePlural: target.objectNamePlural,
        filter,
        orderBy: SWEEP_ORDER_BY,
        limit,
      });

      const { queued, skipped } = await enqueueVerifications({
        target,
        config,
        now,
        candidates: records.map((record) => toCandidate(record, target)),
      });

      allowance -= queued;
      result.queued += queued;
      result.skipped += skipped;

      if (queued === 0 || records.length < limit) {
        break;
      }
    }

    results.push(result);
  }

  return { results };
};

// Event triggers can't watch objects created after the build, so changes on
// custom objects are found by polling updatedAt instead.
export const selectChangedRecordCandidates = ({
  records,
  target,
  config,
  since,
}: {
  records: VerificationRecord[];
  target: VerificationTarget;
  config: ReacherConfig;
  since: string;
}): VerificationCandidate[] =>
  records.flatMap((record) => {
    const emails = toEmailFingerprint(
      readEmailAddresses(record, getEmailFieldNames(target)),
    );
    const checkedEmails = normalizeEmail(record.reacherCheckedEmail);
    const createdAt = Date.parse(String(record.createdAt ?? ''));
    const isNew = !Number.isNaN(createdAt) && createdAt >= Date.parse(since);

    if (emails === '' || record.reacherStatus === 'PENDING') {
      return [];
    }

    if (isNew && checkedEmails === '') {
      return config.verifyOnCreate ? [toCandidate(record, target)] : [];
    }

    // An existing record with no previous check is left to the backfill.
    if (checkedEmails === '' || checkedEmails === emails) {
      return [];
    }

    return config.verifyOnEmailChange ? [toCandidate(record, target)] : [];
  });

const sweepCustomTarget = async ({
  target,
  config,
  now,
}: {
  target: VerificationTarget;
  config: ReacherConfig;
  now: number;
}): Promise<TargetSweepResult & { hasMore: boolean }> => {
  const cursor = await getSweepCursor(target.objectNameSingular);
  const result = {
    objectNameSingular: target.objectNameSingular,
    queued: 0,
    skipped: 0,
    hasMore: false,
  };

  if (cursor === null) {
    await setSweepCursor(target.objectNameSingular, {
      since: new Date(now).toISOString(),
    });

    return result;
  }

  let startingAfter = cursor.startingAfter;
  let latestUpdatedAt = Date.parse(cursor.since);

  for (let page = 0; page < CHANGED_RECORD_PAGES_PER_RUN; page += 1) {
    const { records, hasNextPage, endCursor } = await findRecordsPage({
      objectNamePlural: target.objectNamePlural,
      filter: buildChangedSinceFilter({ target, since: cursor.since }),
      orderBy: CHANGED_SINCE_ORDER_BY,
      limit: MAX_JOBS_PER_ENQUEUE,
      startingAfter,
    });

    const { queued, skipped } = await enqueueVerifications({
      target,
      config,
      now,
      candidates: selectChangedRecordCandidates({
        records,
        target,
        config,
        since: cursor.since,
      }),
    });

    result.queued += queued;
    result.skipped += skipped;

    for (const record of records) {
      const updatedAt = Date.parse(String(record.updatedAt ?? ''));

      if (!Number.isNaN(updatedAt) && updatedAt > latestUpdatedAt) {
        latestUpdatedAt = updatedAt;
      }
    }

    if (!hasNextPage || !isNonEmptyString(endCursor)) {
      await setSweepCursor(target.objectNameSingular, {
        since: new Date(latestUpdatedAt - CURSOR_OVERLAP_MS).toISOString(),
      });

      return result;
    }

    startingAfter = endCursor;
  }

  await setSweepCursor(target.objectNameSingular, {
    since: cursor.since,
    startingAfter,
  });

  return { ...result, hasMore: true };
};

export const handleCustomObjectSweep = async (
  payload: { objectNameSingular?: string } = {},
  {
    config = getReacherConfig(),
    now = Date.now(),
  }: { config?: ReacherConfig; now?: number } = {},
): Promise<{ results: TargetSweepResult[] }> => {
  const targets = (await getCustomTargets()).filter(
    (target) =>
      target.isEnabled &&
      (!isNonEmptyString(payload?.objectNameSingular) ||
        target.objectNameSingular === payload.objectNameSingular),
  );
  const results: TargetSweepResult[] = [];

  for (const target of targets) {
    const { hasMore, ...result } = await sweepCustomTarget({
      target,
      config,
      now,
    });

    results.push(result);

    if (hasMore) {
      await enqueueJobs({
        logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.customObjectSweep,
        jobs: [
          {
            jobId: `reacher-sweep-${target.objectNameSingular}-${now}`,
            payload: { objectNameSingular: target.objectNameSingular },
          },
        ],
      });
    }
  }

  return { results };
};
