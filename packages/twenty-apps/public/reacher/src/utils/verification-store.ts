import { kv } from 'twenty-sdk/logic-function';

import { type VerificationResult } from 'src/types/verification.types';
import { hashText } from 'src/utils/hash-text';
import { DAY_MS, isWithinDays } from 'src/utils/should-verify';

const AUTH_PAUSE_KEY = 'auth-paused-until';
const AUTH_PAUSE_MS = 10 * 60 * 1000;

type CachedVerification = {
  result: VerificationResult;
};

const getCacheKey = (email: string) => `email:${hashText(email)}`;

const getBudgetKey = (now: number) =>
  `budget:${new Date(now).toISOString().slice(0, 10)}`;

export const getCachedVerification = async ({
  email,
  freshnessDays,
  now = Date.now(),
}: {
  email: string;
  freshnessDays: number;
  now?: number;
}): Promise<VerificationResult | null> => {
  const cached = await kv.get<CachedVerification>(getCacheKey(email));

  if (
    cached === null ||
    !isWithinDays({ isoDate: cached.result?.checkedAt, days: freshnessDays, now })
  ) {
    return null;
  }

  return cached.result;
};

export const setCachedVerification = async (
  result: VerificationResult,
): Promise<void> => {
  if (result.status === 'ERROR' || result.status === 'PENDING') {
    return;
  }

  await kv.set<CachedVerification>(getCacheKey(result.checkedEmail), {
    result,
  });
};

// The store has no atomic increment, so concurrent workers can overshoot slightly.
export const reserveDailyBudget = async ({
  dailyLimit,
  now = Date.now(),
}: {
  dailyLimit: number;
  now?: number;
}): Promise<boolean> => {
  if (dailyLimit <= 0) {
    return true;
  }

  const key = getBudgetKey(now);
  const used = (await kv.get<number>(key)) ?? 0;

  if (used >= dailyLimit) {
    return false;
  }

  await kv.set(key, used + 1);

  return true;
};

export const getRemainingDailyBudget = async ({
  dailyLimit,
  now = Date.now(),
}: {
  dailyLimit: number;
  now?: number;
}): Promise<number> => {
  if (dailyLimit <= 0) {
    return Number.POSITIVE_INFINITY;
  }

  const used = (await kv.get<number>(getBudgetKey(now))) ?? 0;

  return Math.max(0, dailyLimit - used);
};

export const msUntilNextUtcDay = (now: number = Date.now()): number =>
  DAY_MS - (now % DAY_MS);

export const getAuthPausedUntil = async (
  now: number = Date.now(),
): Promise<number | null> => {
  const pausedUntil = await kv.get<number>(AUTH_PAUSE_KEY);

  return typeof pausedUntil === 'number' && pausedUntil > now
    ? pausedUntil
    : null;
};

export const pauseAfterAuthFailure = async (
  now: number = Date.now(),
): Promise<void> => {
  await kv.set(AUTH_PAUSE_KEY, now + AUTH_PAUSE_MS);
};

export const clearAuthPause = async (): Promise<void> => {
  await kv.delete(AUTH_PAUSE_KEY);
};
