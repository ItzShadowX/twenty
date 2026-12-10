import { VERIFICATION_FIELDS } from 'src/constants/verification-fields';
import { type VerificationResult } from 'src/types/verification.types';

export const buildVerificationPatch = (
  result: VerificationResult,
): Record<string, unknown> => ({
  [VERIFICATION_FIELDS.status.name]: result.status,
  [VERIFICATION_FIELDS.reason.name]: result.reason,
  [VERIFICATION_FIELDS.details.name]: result.details,
  [VERIFICATION_FIELDS.checkedEmail.name]: result.checkedEmail,
  [VERIFICATION_FIELDS.lastCheckedAt.name]: result.checkedAt,
  [VERIFICATION_FIELDS.isCatchAll.name]: result.isCatchAll,
  [VERIFICATION_FIELDS.isDisposable.name]: result.isDisposable,
  [VERIFICATION_FIELDS.isRoleAccount.name]: result.isRoleAccount,
});

export const CLEARED_VERIFICATION_PATCH: Record<string, unknown> = {
  [VERIFICATION_FIELDS.status.name]: null,
  [VERIFICATION_FIELDS.reason.name]: null,
  [VERIFICATION_FIELDS.details.name]: null,
  [VERIFICATION_FIELDS.checkedEmail.name]: null,
  [VERIFICATION_FIELDS.lastCheckedAt.name]: null,
  [VERIFICATION_FIELDS.isCatchAll.name]: null,
  [VERIFICATION_FIELDS.isDisposable.name]: null,
  [VERIFICATION_FIELDS.isRoleAccount.name]: null,
};

export const PENDING_VERIFICATION_PATCH: Record<string, unknown> = {
  [VERIFICATION_FIELDS.status.name]: 'PENDING',
  [VERIFICATION_FIELDS.reason.name]: 'Waiting for Reacher',
};

export const DAILY_LIMIT_PENDING_PATCH: Record<string, unknown> = {
  [VERIFICATION_FIELDS.status.name]: 'PENDING',
  [VERIFICATION_FIELDS.reason.name]:
    'Daily verification limit reached. Continues after midnight UTC.',
};
