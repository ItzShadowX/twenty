import { isDefined } from 'twenty-shared/utils';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_WARMUP_START_CAP = 10;
const DEFAULT_WARMUP_INCREMENT = 5;
const DEFAULT_WARMUP_INTERVAL_DAYS = 2;

export const computeEmailWarmupDailyCap = ({
  warmupEnabled,
  warmupStartCap,
  warmupIncrement,
  warmupIntervalDays,
  warmupStartedAt,
  dailySendCapOverride,
  now = new Date(),
}: {
  warmupEnabled: boolean;
  warmupStartCap?: number | null;
  warmupIncrement?: number | null;
  warmupIntervalDays?: number | null;
  warmupStartedAt?: Date | null;
  dailySendCapOverride?: number | null;
  now?: Date;
}): {
  effectiveDailyCap: number | null;
  isWarmingUp: boolean;
} => {
  if (!warmupEnabled) {
    return {
      effectiveDailyCap: dailySendCapOverride ?? null,
      isWarmingUp: false,
    };
  }

  const startCap = Math.max(1, warmupStartCap ?? DEFAULT_WARMUP_START_CAP);
  const increment = Math.max(1, warmupIncrement ?? DEFAULT_WARMUP_INCREMENT);
  const intervalDays = Math.max(
    1,
    warmupIntervalDays ?? DEFAULT_WARMUP_INTERVAL_DAYS,
  );
  const startedAtMs = warmupStartedAt?.getTime() ?? now.getTime();
  const elapsedDays = Math.max(0, (now.getTime() - startedAtMs) / ONE_DAY_MS);
  const completedSteps = Math.floor(elapsedDays / intervalDays);
  const rampCap = startCap + completedSteps * increment;

  if (isDefined(dailySendCapOverride)) {
    const capped = Math.min(rampCap, dailySendCapOverride);

    return {
      effectiveDailyCap: capped,
      isWarmingUp: capped < dailySendCapOverride,
    };
  }

  return {
    effectiveDailyCap: rampCap,
    isWarmingUp: true,
  };
};
