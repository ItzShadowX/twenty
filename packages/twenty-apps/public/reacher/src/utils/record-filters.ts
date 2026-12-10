import { VERIFICATION_FIELDS } from 'src/constants/verification-fields';
import { type VerificationTarget } from 'src/types/verification.types';

const STATUS = VERIFICATION_FIELDS.status.name;
const LAST_CHECKED_AT = VERIFICATION_FIELDS.lastCheckedAt.name;

const quote = (value: string) => JSON.stringify(value);

export const hasEmailFilter = (target: VerificationTarget): string => {
  const conditions = target.emailFields.map(
    (field) => `${field.name}.primaryEmail[neq]:""`,
  );

  return conditions.length === 1 ? conditions[0] : `or(${conditions.join(',')})`;
};

export const buildChangedSinceFilter = ({
  target,
  since,
}: {
  target: VerificationTarget;
  since: string;
}) => `and(${hasEmailFilter(target)},updatedAt[gte]:${quote(since)})`;

export const buildSweepFilter = ({
  target,
  stalePendingBefore,
  errorRetryBefore,
  reverifyBefore,
  includeNeverChecked,
}: {
  target: VerificationTarget;
  stalePendingBefore: string;
  errorRetryBefore: string;
  reverifyBefore?: string;
  includeNeverChecked: boolean;
}): string => {
  const conditions = [
    `and(${STATUS}[eq]:PENDING,updatedAt[lt]:${quote(stalePendingBefore)})`,
    `and(${STATUS}[eq]:ERROR,${LAST_CHECKED_AT}[lt]:${quote(errorRetryBefore)})`,
    ...(reverifyBefore === undefined
      ? []
      : [
          `and(${STATUS}[in]:["SAFE","RISKY","INVALID","UNKNOWN"],${LAST_CHECKED_AT}[lt]:${quote(reverifyBefore)})`,
        ]),
    ...(includeNeverChecked ? [`${STATUS}[is]:NULL`] : []),
  ];

  return `and(${hasEmailFilter(target)},or(${conditions.join(',')}))`;
};

export const SWEEP_ORDER_BY = `${LAST_CHECKED_AT}[AscNullsFirst]`;
export const CHANGED_SINCE_ORDER_BY = 'updatedAt[AscNullsFirst]';
