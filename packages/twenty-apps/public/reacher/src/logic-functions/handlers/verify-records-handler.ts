import { isNonEmptyString, isString } from '@sniptt/guards';
import { enqueueJobs } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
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
import {
  countRecordsMatching,
  listRecordIdsPage,
  readSelectionFilter,
  type SelectionFilter,
} from 'src/utils/selection-filter';
import {
  findEnabledTarget,
  getEmailFieldNames,
} from 'src/utils/target-registry';

export type VerifyRecordsInput = {
  objectNameSingular?: unknown;
  recordIds?: unknown;
  selectionFilter?: unknown;
  countOnly?: unknown;
  force?: unknown;
};

export type VerifySelectionPagePayload = {
  objectNameSingular: string;
  filter: SelectionFilter;
  after?: string;
  force: boolean;
};

export type VerifyRecordsResult =
  | { success: true; queued: number; skipped: number; message: string }
  | { success: true; count: number }
  | { success: false; status: number; message: string };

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

const verifyRecordIds = async ({
  target,
  recordIds,
  config,
  force,
}: {
  target: VerificationTarget;
  recordIds: string[];
  config: ReacherConfig;
  force: boolean;
}) => {
  let queued = 0;
  let skipped = 0;

  for (let index = 0; index < recordIds.length; index += MAX_JOBS_PER_ENQUEUE) {
    const recordIdsChunk = recordIds.slice(index, index + MAX_JOBS_PER_ENQUEUE);
    const records = await findRecords({
      objectNamePlural: target.objectNamePlural,
      filter: buildIdInFilter(recordIdsChunk),
      limit: recordIdsChunk.length,
    });

    const result = await enqueueVerifications({
      target,
      config,
      force,
      candidates: records.map((record) => ({
        recordId: record.id,
        emails: readEmailAddresses(record, getEmailFieldNames(target)),
        record,
      })),
    });

    queued += result.queued;
    skipped += result.skipped + (recordIdsChunk.length - records.length);
  }

  return { queued, skipped };
};

const enqueueSelectionPage = (payload: VerifySelectionPagePayload) =>
  enqueueJobs({
    logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.verifySelectionPage,
    payloads: [payload],
  });

export const verifyRecords = async ({
  input,
  config,
  findTarget = findEnabledTarget,
}: {
  input: VerifyRecordsInput;
  config: ReacherConfig;
  findTarget?: (
    objectNameSingular: string,
  ) => Promise<VerificationTarget | null>;
}): Promise<VerifyRecordsResult> => {
  const { objectNameSingular, force } = input;
  const recordIds = Array.isArray(input.recordIds) ? input.recordIds : [];
  const selectionFilter = readSelectionFilter(input.selectionFilter);

  if (
    !isNonEmptyString(objectNameSingular) ||
    !recordIds.every(isNonEmptyString) ||
    (recordIds.length === 0 && selectionFilter === null)
  ) {
    return {
      success: false,
      status: 400,
      message: 'objectNameSingular and recordIds are required.',
    };
  }

  const target = await findTarget(objectNameSingular);

  if (target === null) {
    return {
      success: false,
      status: 400,
      message: `Email verification is not turned on for ${objectNameSingular}. Turn it on in Settings > Reacher.`,
    };
  }

  const uniqueRecordIds = [...new Set(recordIds.filter(isString))];

  if (input.countOnly === true && uniqueRecordIds.length > 0) {
    return { success: true, count: uniqueRecordIds.length };
  }

  // Large hand-picked selections go through the paged path so the request stays within the route timeout.
  if (uniqueRecordIds.length > MAX_JOBS_PER_ENQUEUE) {
    await enqueueSelectionPage({
      objectNameSingular,
      filter: { id: { in: uniqueRecordIds } },
      force: force !== false,
    });

    return {
      success: true,
      queued: uniqueRecordIds.length,
      skipped: 0,
      message: describeResult(uniqueRecordIds.length, 0),
    };
  }

  // Under Select all the front end sends the view's filter instead of record ids.
  if (uniqueRecordIds.length === 0 && selectionFilter !== null) {
    const count = await countRecordsMatching(target, selectionFilter);

    if (input.countOnly === true) {
      return { success: true, count };
    }

    if (count > 0) {
      await enqueueSelectionPage({
        objectNameSingular,
        filter: selectionFilter,
        force: force !== false,
      });
    }

    return {
      success: true,
      queued: count,
      skipped: 0,
      message: describeResult(count, 0),
    };
  }

  const { queued, skipped } = await verifyRecordIds({
    target,
    recordIds: uniqueRecordIds,
    config,
    force: force !== false,
  });

  return {
    success: true,
    queued,
    skipped,
    message: describeResult(queued, skipped),
  };
};

// One page per run, then the job queues itself for the next page, so selections of any size fit the run timeout.
export const verifySelectionPage = async ({
  payload,
  config,
  findTarget = findEnabledTarget,
}: {
  payload: VerifySelectionPagePayload;
  config: ReacherConfig;
  findTarget?: (
    objectNameSingular: string,
  ) => Promise<VerificationTarget | null>;
}) => {
  const target = await findTarget(payload.objectNameSingular);

  if (target === null) {
    return { queued: 0, skipped: 0 };
  }

  const { recordIds, nextCursor } = await listRecordIdsPage(
    target,
    payload.filter,
    payload.after,
  );
  // The next page is queued before this page's work so a retry never runs a page's work twice.
  if (nextCursor !== undefined) {
    await enqueueSelectionPage({ ...payload, after: nextCursor });
  }

  try {
    const result = await verifyRecordIds({
      target,
      recordIds,
      config,
      force: payload.force,
    });

    return { ...result, nextCursor };
  } catch (error) {
    console.error(
      `Reacher: could not queue verifications for a page of ${recordIds.length} ${payload.objectNameSingular} records`,
      error,
    );

    return { queued: 0, skipped: recordIds.length, nextCursor };
  }
};
