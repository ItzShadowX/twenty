import { isNonEmptyString } from '@sniptt/guards';

import {
  type ReacherConfig,
  type VerificationResult,
  type VerificationStatus,
} from 'src/types/verification.types';
import { getReacherConfig } from 'src/utils/get-reacher-config';
import { mapReacherResponse } from 'src/utils/map-reacher-response';
import { normalizeEmail } from 'src/utils/normalize-email';
import { checkEmailWithReacher } from 'src/utils/reacher-client';
import { getRecord } from 'src/utils/record-client';
import { findEnabledTarget, PERSON_TARGET } from 'src/utils/target-registry';
import {
  getCachedVerification,
  reserveDailyBudget,
  setCachedVerification,
} from 'src/utils/verification-store';
import { verifyRecordEmail } from 'src/utils/verify-record-email';

export type VerifyEmailToolInput = {
  email?: string;
  objectNameSingular?: string;
  recordId?: string;
  force?: boolean;
};

export type VerifyEmailToolResult = {
  success: boolean;
  message: string;
  email?: string;
  status?: VerificationStatus;
  reason?: string;
  isCatchAll?: boolean | null;
  isDisposable?: boolean | null;
  isRoleAccount?: boolean | null;
  recordId?: string;
};

const fromResult = (
  result: VerificationResult,
  message: string,
): VerifyEmailToolResult => ({
  success: result.status !== 'ERROR',
  message,
  email: result.checkedEmail,
  status: result.status,
  reason: result.reason,
  isCatchAll: result.isCatchAll,
  isDisposable: result.isDisposable,
  isRoleAccount: result.isRoleAccount,
});

const verifyAddress = async ({
  email,
  force,
  config,
}: {
  email: string;
  force: boolean;
  config: ReacherConfig;
}): Promise<VerifyEmailToolResult> => {
  if (!force) {
    const cached = await getCachedVerification({
      email,
      freshnessDays: config.freshnessDays,
    });

    if (cached !== null) {
      return fromResult(cached, `Reused a result from ${cached.checkedAt}.`);
    }
  }

  if (!(await reserveDailyBudget({ dailyLimit: config.dailyLimit }))) {
    return {
      success: false,
      email,
      message: 'The daily verification limit is reached. Try again after midnight UTC.',
    };
  }

  const result = mapReacherResponse({
    response: await checkEmailWithReacher({ email, config }),
    email,
    apiVersion: config.apiVersion,
    checkedAt: new Date().toISOString(),
  });

  await setCachedVerification(result);

  return fromResult(result, `Reacher says ${result.status.toLowerCase()}.`);
};

const verifyStoredRecord = async ({
  objectNameSingular,
  recordId,
  force,
  config,
}: {
  objectNameSingular: string;
  recordId: string;
  force: boolean;
  config: ReacherConfig;
}): Promise<VerifyEmailToolResult> => {
  const target = await findEnabledTarget(objectNameSingular);

  if (target === null) {
    return {
      success: false,
      recordId,
      message: `Email verification is not turned on for ${objectNameSingular}.`,
    };
  }

  const outcome = await verifyRecordEmail({
    payload: { objectNameSingular, recordId, emails: [], force },
    config,
    canRetry: false,
  });

  if (outcome.outcome === 'skipped' && outcome.reason === 'record-not-found') {
    return { success: false, recordId, message: 'Record not found.' };
  }

  const record = await getRecord({
    objectNamePlural: target.objectNamePlural,
    recordId,
  });

  return {
    success: outcome.outcome === 'verified' || outcome.outcome === 'skipped',
    recordId,
    message:
      outcome.outcome === 'failed'
        ? outcome.reason
        : outcome.outcome === 'skipped'
          ? `Skipped: ${outcome.reason}.`
          : outcome.outcome === 'deferred'
            ? 'The daily verification limit is reached. It continues after midnight UTC.'
            : `Reacher says ${outcome.status.toLowerCase()}.`,
    email: normalizeEmail(record?.reacherCheckedEmail) || undefined,
    status: record?.reacherStatus ?? undefined,
    reason: typeof record?.reacherReason === 'string' ? record.reacherReason : undefined,
  };
};

export const handleVerifyEmailTool = async (
  input: VerifyEmailToolInput,
  config: ReacherConfig = getReacherConfig(),
): Promise<VerifyEmailToolResult> => {
  const force = input.force === true;

  try {
    if (isNonEmptyString(input.recordId)) {
      return await verifyStoredRecord({
        objectNameSingular: isNonEmptyString(input.objectNameSingular)
          ? input.objectNameSingular
          : PERSON_TARGET.objectNameSingular,
        recordId: input.recordId,
        force,
        config,
      });
    }

    const email = normalizeEmail(input.email);

    if (email === '') {
      return { success: false, message: 'Provide an email or a recordId.' };
    }

    return await verifyAddress({ email, force, config });
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
};
