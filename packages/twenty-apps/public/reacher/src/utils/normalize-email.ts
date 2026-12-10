import { isNonEmptyString, isString } from '@sniptt/guards';

export const normalizeEmail = (email: unknown): string =>
  isString(email) ? email.trim().toLowerCase() : '';

const readFieldAddresses = (value: unknown): unknown[] => {
  if (isString(value)) {
    return [value];
  }

  if (value === null || typeof value !== 'object') {
    return [];
  }

  const { primaryEmail, additionalEmails } = value as {
    primaryEmail?: unknown;
    additionalEmails?: unknown;
  };

  return [
    primaryEmail,
    ...(Array.isArray(additionalEmails) ? additionalEmails : []),
  ];
};

// Primary addresses first, in field order, without duplicates.
export const readEmailAddresses = (
  record: Record<string, unknown> | null | undefined,
  emailFieldNames: string[],
): string[] => {
  const values = emailFieldNames.map((fieldName) =>
    readFieldAddresses(record?.[fieldName]),
  );
  const ordered = [
    ...values.map((addresses) => addresses[0]),
    ...values.flatMap((addresses) => addresses.slice(1)),
  ];

  return [
    ...new Set(ordered.map(normalizeEmail).filter(isNonEmptyString)),
  ];
};

// Stored in reacherCheckedEmail to tell whether the addresses changed.
export const toEmailFingerprint = (emails: string[]): string =>
  emails.join(', ');
