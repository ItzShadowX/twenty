import {
  type DatabaseEventBatchPayload,
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-sdk/logic-function';

import { type VerificationRecord } from 'src/types/verification.types';
import { CLEARED_VERIFICATION_PATCH } from 'src/utils/build-verification-patch';
import {
  enqueueVerifications,
  type EnqueueVerificationsResult,
  type VerificationCandidate,
} from 'src/utils/enqueue-verifications';
import { getReacherConfig } from 'src/utils/get-reacher-config';
import {
  readEmailAddresses,
  toEmailFingerprint,
} from 'src/utils/normalize-email';
import { updateRecords } from 'src/utils/record-client';
import { getEmailFieldNames, getPersonTarget } from 'src/utils/target-registry';

type PersonCreatedBatch = DatabaseEventBatchPayload<
  ObjectRecordCreateEvent<VerificationRecord>
>;

type PersonUpdatedBatch = DatabaseEventBatchPayload<
  ObjectRecordUpdateEvent<VerificationRecord>
>;

const NOTHING_QUEUED: EnqueueVerificationsResult = { queued: 0, skipped: 0 };

export const handlePersonCreated = async (
  batch: PersonCreatedBatch,
): Promise<EnqueueVerificationsResult> => {
  const config = getReacherConfig();

  if (!config.verifyOnCreate) {
    return NOTHING_QUEUED;
  }

  const target = await getPersonTarget();
  const emailFieldNames = getEmailFieldNames(target);

  return enqueueVerifications({
    target,
    config,
    candidates: batch.events.map((event) => ({
      recordId: event.recordId,
      emails: readEmailAddresses(event.properties.after, emailFieldNames),
      record: event.properties.after,
    })),
  });
};

export const handlePersonEmailUpdated = async (
  batch: PersonUpdatedBatch,
): Promise<EnqueueVerificationsResult & { cleared: number }> => {
  const config = getReacherConfig();

  if (!config.verifyOnEmailChange) {
    return { ...NOTHING_QUEUED, cleared: 0 };
  }

  const target = await getPersonTarget();
  const emailFieldNames = getEmailFieldNames(target);
  const candidates: VerificationCandidate[] = [];
  const clearedRecordIds: string[] = [];

  for (const event of batch.events) {
    const previousEmails = readEmailAddresses(
      event.properties.before,
      emailFieldNames,
    );
    const emails = readEmailAddresses(event.properties.after, emailFieldNames);

    if (toEmailFingerprint(emails) === toEmailFingerprint(previousEmails)) {
      continue;
    }

    if (emails.length === 0) {
      clearedRecordIds.push(event.recordId);
      continue;
    }

    candidates.push({
      recordId: event.recordId,
      emails,
      record: event.properties.after,
    });
  }

  await updateRecords({
    objectNamePlural: target.objectNamePlural,
    recordIds: clearedRecordIds,
    data: CLEARED_VERIFICATION_PATCH,
  });

  const result = await enqueueVerifications({
    target,
    config,
    candidates,
  });

  return { ...result, cleared: clearedRecordIds.length };
};
