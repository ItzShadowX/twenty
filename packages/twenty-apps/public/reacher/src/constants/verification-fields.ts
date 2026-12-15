import { type VerificationStatus } from 'src/types/verification.types';

export const VERIFICATION_FIELDS = {
  status: {
    name: 'reacherStatus',
    label: 'Email Status',
    description:
      'Worst Reacher result across the addresses in the verified email field.',
    icon: 'IconMailCheck',
    type: 'SELECT',
  },
  reason: {
    name: 'reacherReason',
    label: 'Email Status Reason',
    description:
      'Why Reacher gave this email status, per address when there are several.',
    icon: 'IconInfoCircle',
    type: 'TEXT',
  },
  details: {
    name: 'reacherDetails',
    label: 'Email Verification Details',
    description: 'Trimmed Reacher response for each verified address.',
    icon: 'IconBraces',
    type: 'RAW_JSON',
  },
  checkedEmail: {
    name: 'reacherCheckedEmail',
    label: 'Verified Email Addresses',
    description: 'The normalized email addresses the email status applies to.',
    icon: 'IconAt',
    type: 'TEXT',
  },
  lastCheckedAt: {
    name: 'reacherLastCheckedAt',
    label: 'Email Last Verified',
    description:
      'When Reacher verified these addresses. With several, the oldest check.',
    icon: 'IconCalendarCheck',
    type: 'DATE_TIME',
  },
  isCatchAll: {
    name: 'reacherIsCatchAll',
    label: 'Catch-all Domain',
    description: 'A verified email domain accepts mail for any address.',
    icon: 'IconInbox',
    type: 'BOOLEAN',
  },
  isDisposable: {
    name: 'reacherIsDisposable',
    label: 'Disposable Email',
    description: 'A verified address belongs to a disposable email provider.',
    icon: 'IconTrash',
    type: 'BOOLEAN',
  },
  isRoleAccount: {
    name: 'reacherIsRoleAccount',
    label: 'Role Account',
    description:
      'A verified address is a role account, such as info@ or sales@.',
    icon: 'IconUsersGroup',
    type: 'BOOLEAN',
  },
} as const;

export type VerificationFieldKey = keyof typeof VERIFICATION_FIELDS;

export const VERIFICATION_FIELD_KEYS = Object.keys(
  VERIFICATION_FIELDS,
) as VerificationFieldKey[];

export const VERIFICATION_STATUS_OPTIONS: ReadonlyArray<{
  value: VerificationStatus;
  label: string;
  color: 'green' | 'orange' | 'red' | 'gray' | 'blue' | 'purple';
  position: number;
}> = [
  { value: 'SAFE', label: 'Safe', color: 'green', position: 0 },
  { value: 'RISKY', label: 'Risky', color: 'orange', position: 1 },
  { value: 'INVALID', label: 'Invalid', color: 'red', position: 2 },
  { value: 'UNKNOWN', label: 'Unknown', color: 'gray', position: 3 },
  { value: 'PENDING', label: 'Pending', color: 'blue', position: 4 },
  { value: 'ERROR', label: 'Error', color: 'purple', position: 5 },
];
