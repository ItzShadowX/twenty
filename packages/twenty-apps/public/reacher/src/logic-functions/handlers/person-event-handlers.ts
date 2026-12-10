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
import { readPrimaryEmail } from 'src/utils/normalize-email';
import { updateRecords } from 'src/utils/record-client';
import { PERSON_TARGET } from 'src/utils/target-registry';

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

  return enqueueVerifications({
    target: PERSON_TARGET,
    config,
    candidates: batch.events.map((event) => ({
      recordId: event.recordId,
      email: readPrimaryEmail(event.properties.after, PERSON_TARGET.emailFieldName),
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

  const candidates: VerificationCandidate[] = [];
  const clearedRecordIds: string[] = [];

  for (const event of batch.events) {
    const previousEmail = readPrimaryEmail(
      event.properties.before,
      PERSON_TARGET.emailFieldName,
    );
    const email = readPrimaryEmail(
      event.properties.after,
      PERSON_TARGET.emailFieldName,
    );

    if (email === previousEmail) {
      continue;
    }

    if (email === '') {
      clearedRecordIds.push(event.recordId);
      continue;
    }

    candidates.push({
      recordId: event.recordId,
      email,
      record: event.properties.after,
    });
  }

  await updateRecords({
    objectNamePlural: PERSON_TARGET.objectNamePlural,
    recordIds: clearedRecordIds,
    data: CLEARED_VERIFICATION_PATCH,
  });

  const result = await enqueueVerifications({
    target: PERSON_TARGET,
    config,
    candidates,
  });

  return { ...result, cleared: clearedRecordIds.length };
};
