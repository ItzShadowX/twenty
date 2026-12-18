import { once } from 'node:events';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';

import { createTransport } from 'nodemailer';

import { buildDeliveryReportRequest } from 'src/engine/core-modules/emailing-domain/drivers/smtp/utils/build-delivery-report-request.util';

describe('SMTP delivery report negotiation', () => {
  beforeEach(() => {
    jest.useRealTimers();
  });

  it.each([
    { advertised: 'after login', request: true, greetings: 2, reports: true },
    { advertised: 'always', request: true, greetings: 1, reports: true },
    { advertised: 'never', request: true, greetings: 2, reports: false },
    { advertised: 'after login', request: false, greetings: 1, reports: false },
  ])(
    'handles DSN advertised $advertised with request=$request',
    async ({ advertised, request, greetings, reports }) => {
      const commands: string[] = [];
      const server = createServer((socket) => {
        let authenticated = false;
        let readingBody = false;

        socket.write('220 localhost\r\n');
        createInterface({ input: socket }).on('line', (line) => {
          if (readingBody) {
            if (line === '.') {
              readingBody = false;
              socket.write('250 queued\r\n');
            }
            return;
          }

          if (line.startsWith('AUTH ')) {
            authenticated = true;
            socket.write('235 authenticated\r\n');
            return;
          }

          commands.push(line);
          if (line.startsWith('EHLO ')) {
            const supportsReports =
              advertised === 'always' ||
              (authenticated && advertised === 'after login');
            socket.write(
              '250-localhost\r\n' +
                (supportsReports ? '250-DSN\r\n' : '') +
                '250 AUTH PLAIN\r\n',
            );
          } else if (line === 'DATA') {
            readingBody = true;
            socket.write('354 go ahead\r\n');
          } else {
            socket.write('250 OK\r\n');
          }
        });
      });

      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const address = server.address();

      if (!address || typeof address === 'string') {
        throw new Error('Expected a TCP listener');
      }

      const transport = createTransport({
        host: '127.0.0.1',
        port: address.port,
        secure: false,
        ignoreTLS: true,
        auth: { user: 'fixture', pass: 'fixture' },
      });

      try {
        await transport.sendMail({
          from: 'sender@example.org',
          to: 'recipient@example.org',
          raw: 'Subject: Test\r\n\r\nHello',
          dsn: buildDeliveryReportRequest(
            request ? 'delivery-1' : undefined,
            'example.org',
          ).dsn,
        });

        expect(
          commands.filter((command) => command.startsWith('EHLO ')),
        ).toHaveLength(greetings);
        expect(
          commands.filter((command) => command.startsWith('MAIL FROM:')),
        ).toEqual([
          'MAIL FROM:<sender@example.org>' +
            (reports ? ' RET=HDRS ENVID=delivery-1' : ''),
        ]);
        expect(
          commands.filter((command) => command.startsWith('RCPT TO:')),
        ).toEqual([
          'RCPT TO:<recipient@example.org>' +
            (reports ? ' NOTIFY=SUCCESS,FAILURE,DELAY' : ''),
        ]);
      } finally {
        transport.close();
        server.close();
      }
    },
  );
});
