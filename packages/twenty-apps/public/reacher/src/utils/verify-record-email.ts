import {
  type ReacherConfig,
  type VerificationResult,
  type VerificationTarget,
  type VerifyRecordJobPayload,
  type VerifyRecordOutcome,
} from 'src/types/verification.types';
import {
  buildVerificationPatch,
  CLEARED_VERIFICATION_PATCH,
  DAILY_LIMIT_PENDING_PATCH,
} from 'src/utils/build-verification-patch';
import { combineVerificationResults } from 'src/utils/combine-verification-results';
import { buildErrorResult, mapReacherResponse } from 'src/utils/map-reacher-response';
import {
  readEmailAddresses,
  toEmailFingerprint,
} from 'src/utils/normalize-email';
import { checkEmailWithReacher } from 'src/utils/reacher-client';
import { ReacherRequestError } from 'src/utils/reacher-request-error';
import { getRecord, updateRecord } from 'src/utils/record-client';
import { DAY_MS, shouldVerify } from 'src/utils/should-verify';
import { findEnabledTarget, getEmailFieldNames } from 'src/utils/target-registry';
import {
  getAuthPausedUntil,
  getCachedVerification,
  msUntilNextUtcDay,
  pauseAfterAuthFailure,
  reserveDailyBudget,
  setCachedVerification,
} from 'src/utils/verification-store';

// A forced check still reuses results from the last few minutes, so a retry
// after a rate limit does not call Reacher again for addresses already done.
const FORCED_CACHE_DAYS = (10 * 60 * 1000) / DAY_MS;

const AUTH_PAUSED_REASON =
  'Paused because Reacher rejected the secret. Fix the secret in the app settings.';

type AddressCheck =
  | { kind: 'result'; result: VerificationResult; fromCache: boolean }
  | { kind: 'daily-limit' };

const writeResult = async ({
  target,
  recordId,
  result,
}: {
  target: VerificationTarget;
  recordId: string;
  result: VerificationResult;
}) =>
  updateRecord({
    objectNamePlural: target.objectNamePlural,
    recordId,
    data: buildVerificationPatch(result),
  });

// Throws ReacherRequestError for rate limits and outages while canRetry is
// true, so the queued caller can hand the retry to the platform.
const checkAddress = async ({
  email,
  config,
  force,
  canRetry,
  now,
}: {
  email: string;
  config: ReacherConfig;
  force: boolean;
  canRetry: boolean;
  now: () => number;
}): Promise<AddressCheck> => {
  const cached = await getCachedVerification({
    email,
    freshnessDays: force ? FORCED_CACHE_DAYS : config.freshnessDays,
    now: now(),
  });

  if (cached !== null) {
    return { kind: 'result', result: cached, fromCache: true };
  }

  const fail = (reason: string): AddressCheck => ({
    kind: 'result',
    fromCache: false,
    result: buildErrorResult({
      email,
      reason,
      checkedAt: new Date(now()).toISOString(),
    }),
  });

  if ((await getAuthPausedUntil(now())) !== null) {
    return fail(AUTH_PAUSED_REASON);
  }

  if (!(await reserveDailyBudget({ dailyLimit: config.dailyLimit, now: now() }))) {
    return { kind: 'daily-limit' };
  }

  try {
    const response = await checkEmailWithReacher({ email, config });
    const result = mapReacherResponse({
      response,
      email,
      apiVersion: config.apiVersion,
      checkedAt: new Date(now()).toISOString(),
    });

    // Cached before the record write so a retry does not call Reacher again.
    await setCachedVerification(result);

    return { kind: 'result', result, fromCache: false };
  } catch (error) {
    if (!(error instanceof ReacherRequestError)) {
      throw error;
    }

    if (error.kind === 'auth') {
      await pauseAfterAuthFailure(now());
    }

    if (error.isRetryable && canRetry) {
      throw error;
    }

    return fail(error.message);
  }
};

export const verifyRecordEmail = async ({
  payload,
  config,
  canRetry,
  now = () => Date.now(),
}: {
  payload: VerifyRecordJobPayload;
  config: ReacherConfig;
  canRetry: boolean;
  now?: () => number;
}): Promise<VerifyRecordOutcome> => {
  const target = await findEnabledTarget(payload.objectNameSingular);

  if (target === null) {
    return { outcome: 'skipped', reason: 'target-disabled' };
  }

  const emailFieldNames = getEmailFieldNames(target);
  const record = await getRecord({
    objectNamePlural: target.objectNamePlural,
    recordId: payload.recordId,
  });

  if (record === null) {
    return { outcome: 'skipped', reason: 'record-not-found' };
  }

  const emails = readEmailAddresses(record, emailFieldNames);

  if (emails.length === 0) {
    if (record.reacherStatus === 'PENDING') {
      await updateRecord({
        objectNamePlural: target.objectNamePlural,
        recordId: record.id,
        data: CLEARED_VERIFICATION_PATCH,
      });
    }

    return { outcome: 'skipped', reason: 'no-email' };
  }

  const decision = shouldVerify({
    record,
    emails,
    force: payload.force,
    freshnessDays: config.freshnessDays,
    now: now(),
  });

  if (!decision.shouldVerify) {
    return { outcome: 'skipped', reason: 'fresh' };
  }

  const results: VerificationResult[] = [];
  let fromCache = true;

  for (const email of emails) {
    const check = await checkAddress({
      email,
      config,
      force: payload.force === true,
      canRetry,
      now,
    });

    if (check.kind === 'daily-limit') {
      // Stays PENDING; the hourly sweep queues it again once the budget resets.
      await updateRecord({
        objectNamePlural: target.objectNamePlural,
        recordId: record.id,
        data: DAILY_LIMIT_PENDING_PATCH,
      });

      return {
        outcome: 'deferred',
        reason: 'daily-limit',
        delayMs: msUntilNextUtcDay(now()),
      };
    }

    fromCache &&= check.fromCache;
    results.push(check.result);
  }

  const result = combineVerificationResults(results);
  const latestRecord = await getRecord({
    objectNamePlural: target.objectNamePlural,
    recordId: record.id,
  });

  if (
    latestRecord === null ||
    toEmailFingerprint(readEmailAddresses(latestRecord, emailFieldNames)) !==
      toEmailFingerprint(emails)
  ) {
    return { outcome: 'skipped', reason: 'email-changed' };
  }

  await writeResult({ target, recordId: record.id, result });

  return result.status === 'ERROR'
    ? { outcome: 'failed', status: 'ERROR', reason: result.reason }
    : { outcome: 'verified', status: result.status, fromCache };
};
