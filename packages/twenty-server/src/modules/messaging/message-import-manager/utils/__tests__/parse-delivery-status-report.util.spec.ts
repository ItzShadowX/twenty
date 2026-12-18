import PostalMime from 'postal-mime';

import { parseDeliveryStatusReport } from 'src/modules/messaging/message-import-manager/utils/parse-delivery-status-report.util';

const buildReport = ({
  statusPart,
  originalPart,
}: {
  statusPart: string;
  originalPart?: string;
}): string =>
  [
    'From: Mail Delivery Subsystem <MAILER-DAEMON@mail.example.com>',
    'To: sender@example.com',
    'Subject: Successfully delivered message',
    'Auto-Submitted: auto-generated',
    'MIME-Version: 1.0',
    'Content-Type: multipart/report; report-type="delivery-status"; boundary="report-boundary"',
    '',
    '--report-boundary',
    'Content-Type: text/plain; charset="utf-8"',
    '',
    'Your message has been delivered.',
    '',
    '--report-boundary',
    'Content-Type: message/delivery-status',
    '',
    statusPart,
    ...(originalPart
      ? [
          '--report-boundary',
          'Content-Type: text/rfc822-headers',
          '',
          originalPart,
        ]
      : []),
    '--report-boundary--',
    '',
  ].join('\r\n');

const parse = async (raw: string) =>
  parseDeliveryStatusReport(await PostalMime.parse(raw));

describe('parseDeliveryStatusReport', () => {
  it('reads the envelope id, original Message-ID and each recipient of a server report', async () => {
    const report = await parse(
      buildReport({
        statusPart: [
          'Reporting-MTA: dns;mail.example.com',
          'Arrival-Date: Wed, 16 Dec 2026 10:00:00 +0000',
          'Original-Envelope-Id: 4f1c2b9e-7a3d-4c55-9a51-0d6c1e2f3a4b',
          '',
          'Final-Recipient: rfc822;Alice@Customer.com',
          'Action: delivered',
          'Status: 2.0.0',
          'Remote-MTA: dns;mx.customer.com',
          '',
          'Final-Recipient: rfc822;bob@customer.com',
          'Action: failed',
          'Status: 5.1.1 (bad destination mailbox address)',
          'Diagnostic-Code: smtp;550 5.1.1 The email account',
          '  does not exist',
          '',
        ].join('\r\n'),
        originalPart: [
          'From: sender@example.com',
          'Message-ID:',
          ' <original-1@example.com>',
          'Subject: Hello',
          '',
        ].join('\r\n'),
      }),
    );

    expect(report).toEqual({
      originalEnvelopeId: '4f1c2b9e-7a3d-4c55-9a51-0d6c1e2f3a4b',
      originalMessageId: '<original-1@example.com>',
      recipients: [
        {
          finalRecipient: 'alice@customer.com',
          action: 'delivered',
          status: '2.0.0',
          diagnosticCode: null,
        },
        {
          finalRecipient: 'bob@customer.com',
          action: 'failed',
          status: '5.1.1',
          diagnosticCode: '550 5.1.1 The email account does not exist',
        },
      ],
    });
  });

  it('decodes an xtext envelope id', async () => {
    const report = await parse(
      buildReport({
        statusPart: [
          'Reporting-MTA: dns;mail.example.com',
          'Original-Envelope-Id: id+2Bwith+3Dsigns',
          '',
          'Final-Recipient: rfc822;alice@customer.com',
          'Action: delayed',
          'Status: 4.4.1',
          '',
        ].join('\r\n'),
      }),
    );

    expect(report?.originalEnvelopeId).toBe('id+with=signs');
    expect(report?.originalMessageId).toBeNull();
  });

  it('returns null when the report has no complete recipient entry', async () => {
    const report = await parse(
      buildReport({
        statusPart: [
          'Reporting-MTA: dns;mail.example.com',
          '',
          'Final-Recipient: rfc822;alice@customer.com',
          '',
        ].join('\r\n'),
      }),
    );

    expect(report).toBeNull();
  });

  it('ignores reports attached to ordinary messages', async () => {
    const raw = buildReport({
      statusPart:
        'Reporting-MTA: dns;mail.example.com\r\n\r\nFinal-Recipient: rfc822;alice@example.com\r\nAction: failed\r\nStatus: 5.1.1\r\n',
    });
    expect(
      await parse(raw.replace('multipart/report', 'multipart/mixed')),
    ).toBeNull();
  });

  it('reads the original message from a full-message bounce with an empty return path', async () => {
    const report = buildReport({
      statusPart:
        'Reporting-MTA: dns;mail.example.com\r\n\r\nFinal-Recipient: rfc822;alice@example.com\r\nAction: failed\r\nStatus: 5.1.1\r\n',
      originalPart: 'Message-ID: <original@example.com>\r\n\r\nBody\r\n',
    }).replace('text/rfc822-headers', 'message/rfc822');
    expect(
      (await parse('Return-Path: <>\r\n' + report))?.originalMessageId,
    ).toBe('<original@example.com>');
    expect(
      await parse('Return-Path: <user@example.com>\r\n' + report),
    ).toBeNull();
  });

  it('returns null for an ordinary email', async () => {
    const report = await parse(
      [
        'From: alice@customer.com',
        'To: sender@example.com',
        'Subject: Re: Hello',
        'Content-Type: text/plain',
        '',
        'Thanks!',
        '',
      ].join('\r\n'),
    );

    expect(report).toBeNull();
  });
});
