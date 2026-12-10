import { isNonEmptyString, isString } from '@sniptt/guards';

import {
  type ReacherConfig,
  type VerificationTarget,
} from 'src/types/verification.types';
import {
  enqueueVerifications,
  MAX_JOBS_PER_ENQUEUE,
} from 'src/utils/enqueue-verifications';
import { readEmailAddresses } from 'src/utils/normalize-email';
import { buildIdInFilter, findRecords } from 'src/utils/record-client';
import { syncVerificationTargets } from 'src/utils/sync-verification-targets';
import { findActiveTarget, getEmailFieldNames } from 'src/utils/target-registry';

export const MAX_RECORDS_PER_REQUEST = 1000;

export type VerifyRecordsInput = {
  objectNameSingular?: unknown;
  recordIds?: unknown;
  force?: unknown;
};

export type VerifyRecordsResult =
  | { success: true; queued: number; skipped: number; message: string }
  | { success: false; status: number; message: string };

// An object that got its email field in the last few minutes is not set up
// until the next sweep, so the first request sets it up itself.
const findOrSetUpTarget = async (
  objectNameSingular: string,
): Promise<VerificationTarget | null> => {
  const target = await findActiveTarget(objectNameSingular);

  if (target !== null) {
    return target;
  }

  await syncVerificationTargets();

  return findActiveTarget(objectNameSingular);
};

const describeResult = (queued: number, skipped: number): string => {
  if (queued === 0) {
    return skipped === 1
      ? 'Nothing to verify: the record has no email.'
      : 'Nothing to verify: the selected records have no email.';
  }

  const queuedText = queued === 1 ? '1 record' : `${queued} records`;
  const skippedText = skipped > 0 ? ` ${skipped} skipped.` : '';

  return `Verifying emails on ${queuedText}.${skippedText}`;
};

export const verifyRecords = async ({
  input,
  config,
  findTarget = findOrSetUpTarget,
}: {
  input: VerifyRecordsInput;
  config: ReacherConfig;
  findTarget?: (objectNameSingular: string) => Promise<VerificationTarget | null>;
}): Promise<VerifyRecordsResult> => {
  const { objectNameSingular, recordIds, force } = input;

  if (
    !isNonEmptyString(objectNameSingular) ||
    !Array.isArray(recordIds) ||
    !recordIds.every(isNonEmptyString)
  ) {
    return {
      success: false,
      status: 400,
      message: 'objectNameSingular and recordIds are required.',
    };
  }

  if (recordIds.length > MAX_RECORDS_PER_REQUEST) {
    return {
      success: false,
      status: 400,
      message: `Select at most ${MAX_RECORDS_PER_REQUEST} records at a time.`,
    };
  }

  const target = await findTarget(objectNameSingular);

  if (target === null) {
    return {
      success: false,
      status: 400,
      message: `Email verification is not available for ${objectNameSingular}: it has no email field, or setting it up failed. See Settings > Reacher.`,
    };
  }

  const uniqueRecordIds = [...new Set(recordIds.filter(isString))];
  let queued = 0;
  let skipped = 0;

  for (
    let index = 0;
    index < uniqueRecordIds.length;
    index += MAX_JOBS_PER_ENQUEUE
  ) {
    const recordIdsChunk = uniqueRecordIds.slice(
      index,
      index + MAX_JOBS_PER_ENQUEUE,
    );
    const records = await findRecords({
      objectNamePlural: target.objectNamePlural,
      filter: buildIdInFilter(recordIdsChunk),
      limit: recordIdsChunk.length,
    });

    const result = await enqueueVerifications({
      target,
      config,
      force: force !== false,
      candidates: records.map((record) => ({
        recordId: record.id,
        emails: readEmailAddresses(record, getEmailFieldNames(target)),
        record,
      })),
    });

    queued += result.queued;
    skipped += result.skipped + (recordIdsChunk.length - records.length);
  }

  return {
    success: true,
    queued,
    skipped,
    message: describeResult(queued, skipped),
  };
};
