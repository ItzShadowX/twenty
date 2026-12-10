import { isNonEmptyString, isString } from '@sniptt/guards';

export const normalizeEmail = (email: unknown): string =>
  isString(email) ? email.trim().toLowerCase() : '';

export const readPrimaryEmail = (
  record: Record<string, unknown> | null | undefined,
  emailFieldName: string,
): string => {
  const emailsValue = record?.[emailFieldName];

  if (isString(emailsValue)) {
    return normalizeEmail(emailsValue);
  }

  if (emailsValue !== null && typeof emailsValue === 'object') {
    const primaryEmail = (emailsValue as { primaryEmail?: unknown })
      .primaryEmail;

    return isNonEmptyString(primaryEmail) ? normalizeEmail(primaryEmail) : '';
  }

  return '';
};
