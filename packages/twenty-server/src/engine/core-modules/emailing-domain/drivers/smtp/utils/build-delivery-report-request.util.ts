import { randomUUID } from 'node:crypto';

import { isNonEmptyString } from '@sniptt/guards';
import { type SMTPEnvelopeDsn } from 'nodemailer';

export const DELIVERY_REPORT_MESSAGE_ID_PREFIX = '<dsn.';

// The prefix lets the audit distinguish sends that requested a report from
// historical mail, even if the first report never arrives.
export const buildDeliveryReportRequest = (
  envelopeId: string | undefined,
  domain: string,
): { dsn?: SMTPEnvelopeDsn; messageId?: string } => {
  if (!isNonEmptyString(envelopeId)) {
    return {};
  }

  return {
    messageId: `${DELIVERY_REPORT_MESSAGE_ID_PREFIX}${randomUUID()}@${domain}>`,
    dsn: {
      id: envelopeId,
      return: 'headers',
      notify: ['SUCCESS', 'FAILURE', 'DELAY'],
    },
  };
};
