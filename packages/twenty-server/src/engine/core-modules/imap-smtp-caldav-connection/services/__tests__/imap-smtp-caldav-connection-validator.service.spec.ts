import { UserInputError } from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import { EmailConnectionSecurity } from 'src/engine/core-modules/imap-smtp-caldav-connection/enums/email-connection-security.enum';
import { ImapSmtpCaldavValidatorService } from 'src/engine/core-modules/imap-smtp-caldav-connection/services/imap-smtp-caldav-connection-validator.service';
import { type PlaintextString } from 'src/engine/core-modules/secret-encryption/branded-strings/plaintext-string.type';
import { type SecureHttpClientService } from 'src/engine/core-modules/secure-http-client/secure-http-client.service';

describe('ImapSmtpCaldavValidatorService', () => {
  const getValidatedHost = jest.fn().mockResolvedValue('93.184.216.34');
  const service = new ImapSmtpCaldavValidatorService({
    getValidatedHost,
  } as unknown as SecureHttpClientService);

  const existingParams = {
    host: 'smtp.company.com',
    port: 587,
    username: 'support@company.com',
    password: 'super-secret-password' as PlaintextString,
    connectionSecurity: EmailConnectionSecurity.STARTTLS,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reuses existing password when host, port, username, and connectionSecurity are unchanged', async () => {
    const validated = await service.validateProtocolConnectionParams({
      params: {
        host: 'SMTP.COMPANY.COM',
        port: 587,
        username: 'support@company.com',
        connectionSecurity: EmailConnectionSecurity.STARTTLS,
      },
      existingProtocolParams: existingParams,
    });

    expect(validated.password).toBe('super-secret-password');
  });

  it('rejects omitting password when host, port, username, or connectionSecurity changes', async () => {
    await expect(
      service.validateProtocolConnectionParams({
        params: {
          host: 'attacker.example.com',
          port: 587,
          username: 'support@company.com',
          connectionSecurity: EmailConnectionSecurity.STARTTLS,
        },
        existingProtocolParams: existingParams,
      }),
    ).rejects.toBeInstanceOf(UserInputError);

    await expect(
      service.validateProtocolConnectionParams({
        params: {
          host: 'smtp.company.com',
          port: 587,
          username: 'support@company.com',
          connectionSecurity: EmailConnectionSecurity.NONE,
        },
        existingProtocolParams: existingParams,
      }),
    ).rejects.toBeInstanceOf(UserInputError);
  });
});
