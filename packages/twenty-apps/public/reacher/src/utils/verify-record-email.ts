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
import { buildErrorResult, mapReacherResponse } from 'src/utils/map-reacher-response';
import { readPrimaryEmail } from 'src/utils/normalize-email';
import { checkEmailWithReacher } from 'src/utils/reacher-client';
import { ReacherRequestError } from 'src/utils/reacher-request-error';
import { getRecord, updateRecord } from 'src/utils/record-client';
import { shouldVerify } from 'src/utils/should-verify';
import { findEnabledTarget } from 'src/utils/target-registry';
import {
  getAuthPausedUntil,
  getCachedVerification,
  msUntilNextUtcDay,
  pauseAfterAuthFailure,
  reserveDailyBudget,
  setCachedVerification,
} from 'src/utils/verification-store';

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

  const record = await getRecord({
    objectNamePlural: target.objectNamePlural,
    recordId: payload.recordId,
  });

  if (record === null) {
    return { outcome: 'skipped', reason: 'record-not-found' };
  }

  const email = readPrimaryEmail(record, target.emailFieldName);

  if (email === '') {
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
    email,
    force: payload.force,
    freshnessDays: config.freshnessDays,
    now: now(),
  });

  if (!decision.shouldVerify) {
    return { outcome: 'skipped', reason: 'fresh' };
  }

  if (payload.force !== true) {
    const cached = await getCachedVerification({
      email,
      freshnessDays: config.freshnessDays,
      now: now(),
    });

    if (cached !== null) {
      await writeResult({ target, recordId: record.id, result: cached });

      return { outcome: 'verified', status: cached.status, fromCache: true };
    }
  }

  const failWith = async (reason: string): Promise<VerifyRecordOutcome> => {
    await writeResult({
      target,
      recordId: record.id,
      result: buildErrorResult({
        email,
        reason,
        checkedAt: new Date(now()).toISOString(),
      }),
    });

    return { outcome: 'failed', status: 'ERROR', reason };
  };

  if ((await getAuthPausedUntil(now())) !== null) {
    return failWith(
      'Paused because Reacher rejected the secret. Fix the secret in the app settings.',
    );
  }

  if (!(await reserveDailyBudget({ dailyLimit: config.dailyLimit, now: now() }))) {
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

  let result: VerificationResult;

  try {
    const response = await checkEmailWithReacher({ email, config });

    result = mapReacherResponse({
      response,
      email,
      apiVersion: config.apiVersion,
      checkedAt: new Date(now()).toISOString(),
    });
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

    return failWith(error.message);
  }

  // Cache before writing so a retry after a failed write does not call Reacher again.
  await setCachedVerification(result);

  const latestRecord = await getRecord({
    objectNamePlural: target.objectNamePlural,
    recordId: record.id,
  });

  if (
    latestRecord === null ||
    readPrimaryEmail(latestRecord, target.emailFieldName) !== email
  ) {
    return { outcome: 'skipped', reason: 'email-changed' };
  }

  await writeResult({ target, recordId: record.id, result });

  return { outcome: 'verified', status: result.status, fromCache: false };
};
