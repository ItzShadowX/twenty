import {
  type VerificationResult,
  type VerificationStatus,
} from 'src/types/verification.types';
import { toEmailFingerprint } from 'src/utils/normalize-email';

// ERROR wins so the sweep retries the record; cached addresses cost nothing then.
const STATUS_SEVERITY: Record<VerificationStatus, number> = {
  SAFE: 0,
  UNKNOWN: 1,
  RISKY: 2,
  INVALID: 3,
  PENDING: 4,
  ERROR: 5,
};

const combineFlags = (values: (boolean | null)[]): boolean | null =>
  values.some((value) => value === true)
    ? true
    : values.every((value) => value === null)
      ? null
      : false;

const describeResults = (results: VerificationResult[]): string => {
  if (results.length === 1) {
    return results[0].reason;
  }

  const problems = results.filter((result) => result.status !== 'SAFE');

  if (problems.length === 0) {
    return `All ${results.length} addresses accept mail`;
  }

  return problems
    .map((result) => `${result.checkedEmail}: ${result.reason}`)
    .join('; ');
};

export const combineVerificationResults = (
  results: VerificationResult[],
): VerificationResult => {
  const status = results.reduce<VerificationStatus>(
    (worst, result) =>
      STATUS_SEVERITY[result.status] > STATUS_SEVERITY[worst]
        ? result.status
        : worst,
    'SAFE',
  );

  // The oldest check decides when the record is due for re-verification.
  const checkedAt = results
    .map((result) => result.checkedAt)
    .reduce((oldest, current) => (current < oldest ? current : oldest));

  return {
    status,
    reason: describeResults(results),
    details: {
      addresses: Object.fromEntries(
        results.map((result) => [
          result.checkedEmail,
          {
            status: result.status,
            reason: result.reason,
            checkedAt: result.checkedAt,
            result: result.details,
          },
        ]),
      ),
    },
    checkedEmail: toEmailFingerprint(results.map((result) => result.checkedEmail)),
    checkedAt,
    isCatchAll: combineFlags(results.map((result) => result.isCatchAll)),
    isDisposable: combineFlags(results.map((result) => result.isDisposable)),
    isRoleAccount: combineFlags(results.map((result) => result.isRoleAccount)),
  };
};
