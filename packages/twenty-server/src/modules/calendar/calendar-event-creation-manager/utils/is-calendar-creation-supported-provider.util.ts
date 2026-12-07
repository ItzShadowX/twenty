import { ConnectedAccountProvider } from 'twenty-shared/types';

export const isCalendarCreationSupportedProvider = (
  provider: ConnectedAccountProvider,
): boolean =>
  provider === ConnectedAccountProvider.GOOGLE ||
  provider === ConnectedAccountProvider.MICROSOFT ||
  provider === ConnectedAccountProvider.IMAP_SMTP_CALDAV ||
  provider === ConnectedAccountProvider.EMAIL_GROUP;
