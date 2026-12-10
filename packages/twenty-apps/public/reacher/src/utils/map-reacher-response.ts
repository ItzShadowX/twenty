import {
  type ReacherApiVersion,
  type ReacherCheckEmailResponse,
  type VerificationResult,
  type VerificationStatus,
} from 'src/types/verification.types';
import { buildVerificationReason } from 'src/utils/build-verification-reason';

const STATUS_BY_REACHABILITY: Record<
  ReacherCheckEmailResponse['is_reachable'],
  VerificationStatus
> = {
  safe: 'SAFE',
  risky: 'RISKY',
  invalid: 'INVALID',
  unknown: 'UNKNOWN',
};

const readBoolean = (value: unknown): boolean | null =>
  typeof value === 'boolean' ? value : null;

const trimDetails = (
  response: ReacherCheckEmailResponse,
  apiVersion: ReacherApiVersion,
  checkedAt: string,
): Record<string, unknown> => {
  const { haveibeenpwned: _haveibeenpwned, ...misc } = response.misc ?? {};

  return {
    is_reachable: response.is_reachable,
    misc,
    mx: response.mx ?? null,
    smtp: response.smtp ?? null,
    syntax: response.syntax ?? null,
    duration: response.debug?.duration ?? null,
    apiVersion,
    checkedAt,
  };
};

export const mapReacherResponse = ({
  response,
  email,
  apiVersion,
  checkedAt,
}: {
  response: ReacherCheckEmailResponse;
  email: string;
  apiVersion: ReacherApiVersion;
  checkedAt: string;
}): VerificationResult => ({
  status: STATUS_BY_REACHABILITY[response.is_reachable],
  reason: buildVerificationReason(response),
  details: trimDetails(response, apiVersion, checkedAt),
  checkedEmail: email,
  checkedAt,
  isCatchAll: readBoolean(response.smtp?.is_catch_all),
  isDisposable: readBoolean(response.misc?.is_disposable),
  isRoleAccount: readBoolean(response.misc?.is_role_account),
});

export const buildErrorResult = ({
  email,
  reason,
  checkedAt,
}: {
  email: string;
  reason: string;
  checkedAt: string;
}): VerificationResult => ({
  status: 'ERROR',
  reason,
  details: null,
  checkedEmail: email,
  checkedAt,
  isCatchAll: null,
  isDisposable: null,
  isRoleAccount: null,
});
