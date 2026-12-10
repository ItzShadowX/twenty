import {
  type LogicFunctionExecutionContext,
  type LogicFunctionJobFailure,
  RetryableLogicFunctionError,
} from 'twenty-sdk/logic-function';

import {
  type VerifyRecordJobPayload,
  type VerifyRecordOutcome,
} from 'src/types/verification.types';
import { buildVerificationPatch } from 'src/utils/build-verification-patch';
import { getReacherConfig } from 'src/utils/get-reacher-config';
import { buildErrorResult } from 'src/utils/map-reacher-response';
import { readEmailAddresses, toEmailFingerprint } from 'src/utils/normalize-email';
import { ReacherRequestError } from 'src/utils/reacher-request-error';
import { getRecord, updateRecord } from 'src/utils/record-client';
import { findEnabledTarget, getEmailFieldNames } from 'src/utils/target-registry';
import { verifyRecordEmail } from 'src/utils/verify-record-email';

export const handleVerifyRecordJob = async (
  payload: VerifyRecordJobPayload,
  context: LogicFunctionExecutionContext,
): Promise<VerifyRecordOutcome> => {
  try {
    return await verifyRecordEmail({
      payload,
      config: getReacherConfig(),
      canRetry: context.retryCount < context.maxRetries,
    });
  } catch (error) {
    if (error instanceof ReacherRequestError && error.isRetryable) {
      throw new RetryableLogicFunctionError(
        `${error.message} (attempt ${context.retryCount + 1} of ${context.maxRetries + 1})`,
      );
    }

    throw error;
  }
};

export const handleVerifyRecordJobFailure = async ({
  payload,
  error,
}: LogicFunctionJobFailure<VerifyRecordJobPayload>): Promise<void> => {
  const target = await findEnabledTarget(payload.objectNameSingular);

  if (target === null) {
    return;
  }

  const record = await getRecord({
    objectNamePlural: target.objectNamePlural,
    recordId: payload.recordId,
  });

  if (
    record === null ||
    toEmailFingerprint(readEmailAddresses(record, getEmailFieldNames(target))) !==
      toEmailFingerprint(payload.emails)
  ) {
    return;
  }

  await updateRecord({
    objectNamePlural: target.objectNamePlural,
    recordId: record.id,
    data: buildVerificationPatch(
      buildErrorResult({
        email: toEmailFingerprint(payload.emails),
        reason: `Verification did not finish: ${error.message}`.slice(0, 500),
        checkedAt: new Date().toISOString(),
      }),
    ),
  });
};
