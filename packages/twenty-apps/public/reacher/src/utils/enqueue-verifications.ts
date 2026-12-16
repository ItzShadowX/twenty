import { enqueueJobs } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  type ReacherConfig,
  type VerificationRecord,
  type VerificationTarget,
  type VerifyRecordJobPayload,
} from 'src/types/verification.types';
import { PENDING_VERIFICATION_PATCH } from 'src/utils/build-verification-patch';
import { hashText } from 'src/utils/hash-text';
import { normalizeEmail, toEmailFingerprint } from 'src/utils/normalize-email';
import { updateRecords } from 'src/utils/record-client';
import { shouldVerify } from 'src/utils/should-verify';

export const MAX_JOBS_PER_ENQUEUE = 200;
const DEDUPE_WINDOW_MS = 10 * 60 * 1000;

export type VerificationCandidate = {
  recordId: string;
  emails: string[];
  record?: VerificationRecord | null;
};

export type EnqueueVerificationsResult = {
  queued: number;
  skipped: number;
};

// A held job id is never run twice, so automatic triggers share one id per
// record, address set and 10-minute window, while each manual request gets its own.
export const buildVerificationJobId = ({
  objectNameSingular,
  recordId,
  emails,
  force,
  now,
}: {
  objectNameSingular: string;
  recordId: string;
  emails: string[];
  force: boolean;
  now: number;
}): string => {
  const window = force ? now : Math.floor(now / DEDUPE_WINDOW_MS);

  return `reacher-${objectNameSingular}-${recordId}-${hashText(toEmailFingerprint(emails), 12)}-${window}`.slice(
    0,
    128,
  );
};

const chunk = <TItem>(items: TItem[], size: number): TItem[][] => {
  const chunks: TItem[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
};

export const enqueueVerifications = async ({
  target,
  candidates,
  config,
  force = false,
  now = Date.now(),
}: {
  target: VerificationTarget;
  candidates: VerificationCandidate[];
  config: ReacherConfig;
  force?: boolean;
  now?: number;
}): Promise<EnqueueVerificationsResult> => {
  const seenRecordIds = new Set<string>();
  const jobs: { jobId: string; payload: VerifyRecordJobPayload }[] = [];
  let skipped = 0;

  for (const candidate of candidates) {
    if (seenRecordIds.has(candidate.recordId)) {
      continue;
    }

    seenRecordIds.add(candidate.recordId);

    const emails = [
      ...new Set(
        candidate.emails.map(normalizeEmail).filter((email) => email !== ''),
      ),
    ];
    const decision = shouldVerify({
      record: candidate.record ?? null,
      emails,
      force,
      freshnessDays: config.freshnessDays,
      now,
    });

    if (!decision.shouldVerify) {
      skipped += 1;
      continue;
    }

    jobs.push({
      jobId: buildVerificationJobId({
        objectNameSingular: target.objectNameSingular,
        recordId: candidate.recordId,
        emails,
        force,
        now,
      }),
      payload: {
        objectNameSingular: target.objectNameSingular,
        recordId: candidate.recordId,
        emails,
        force,
      },
    });
  }

  for (const jobsChunk of chunk(jobs, MAX_JOBS_PER_ENQUEUE)) {
    // Mark first: a worker that starts right away must not be overwritten by PENDING.
    await updateRecords({
      objectNamePlural: target.objectNamePlural,
      recordIds: jobsChunk.map(({ payload }) => payload.recordId),
      data: PENDING_VERIFICATION_PATCH,
    });

    await enqueueJobs({
      logicFunctionUniversalIdentifier: LOGIC_FUNCTION_IDS.verifyRecordEmail,
      jobs: jobsChunk,
      ...(config.requestsPerMinute > 0
        ? { limiter: { max: config.requestsPerMinute, durationMs: 60_000 } }
        : {}),
    });
  }

  return { queued: jobs.length, skipped };
};
