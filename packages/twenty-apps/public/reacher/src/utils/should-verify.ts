import { isNonEmptyString } from '@sniptt/guards';

import { type VerificationRecord } from 'src/types/verification.types';
import { normalizeEmail, toEmailFingerprint } from 'src/utils/normalize-email';

export const DAY_MS = 24 * 60 * 60 * 1000;

export type ShouldVerifyDecision =
  | { shouldVerify: true }
  | { shouldVerify: false; reason: 'no-email' | 'fresh' };

export const isWithinDays = ({
  isoDate,
  days,
  now,
}: {
  isoDate: string | null | undefined;
  days: number;
  now: number;
}): boolean => {
  if (!isNonEmptyString(isoDate) || days <= 0) {
    return false;
  }

  const timestamp = Date.parse(isoDate);

  return !Number.isNaN(timestamp) && now - timestamp < days * DAY_MS;
};

export const shouldVerify = ({
  record,
  emails,
  force = false,
  freshnessDays,
  now = Date.now(),
}: {
  record: Pick<
    VerificationRecord,
    'reacherStatus' | 'reacherCheckedEmail' | 'reacherLastCheckedAt'
  > | null;
  emails: string[];
  force?: boolean;
  freshnessDays: number;
  now?: number;
}): ShouldVerifyDecision => {
  if (emails.length === 0) {
    return { shouldVerify: false, reason: 'no-email' };
  }

  if (force || record === null) {
    return { shouldVerify: true };
  }

  const isSameEmail =
    normalizeEmail(record.reacherCheckedEmail) === toEmailFingerprint(emails);
  const hasVerdict =
    record.reacherStatus !== 'ERROR' &&
    record.reacherStatus !== 'PENDING' &&
    isNonEmptyString(record.reacherStatus);

  if (
    isSameEmail &&
    hasVerdict &&
    isWithinDays({ isoDate: record.reacherLastCheckedAt, days: freshnessDays, now })
  ) {
    return { shouldVerify: false, reason: 'fresh' };
  }

  return { shouldVerify: true };
};
