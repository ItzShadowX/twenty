import { type ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { ImapSmtpMessageOutboundService } from 'src/modules/messaging/message-outbound-manager/drivers/imap/services/imap-smtp-message-outbound.service';

describe('ImapSmtpMessageOutboundService', () => {
  const sendMail = jest.fn();

  beforeEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  const dependencies = [
    { getClient: async () => ({ sendMail }) },
    {},
    {},
    { findOne: async () => null },
    {},
  ] as unknown as ConstructorParameters<typeof ImapSmtpMessageOutboundService>;
  const service = new ImapSmtpMessageOutboundService(...dependencies);
  const account = {
    id: 'account-1',
    handle: 'sender@example.com',
    workspaceId: 'workspace-1',
  } as ConnectedAccountEntity;
  const message = {
    to: ['recipient@example.org'],
    subject: 'Hello',
    body: 'Hello',
    html: '<p>Hello</p>',
  };

  it('requests reports for a campaign and keeps its Message-ID for later bounces', async () => {
    const result = await service.sendMessage(
      { ...message, deliveryReportEnvelopeId: 'delivery-1' },
      account,
    );

    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        dsn: {
          id: 'delivery-1',
          return: 'headers',
          notify: ['SUCCESS', 'FAILURE', 'DELAY'],
        },
      }),
    );
    expect(result.headerMessageId).toMatch(/^<dsn\.[a-f0-9-]+@example\.com>$/);
  });

  it('leaves ordinary mail out of report tracking', async () => {
    const result = await service.sendMessage(message, account);

    expect(sendMail).toHaveBeenLastCalledWith(
      expect.objectContaining({ dsn: undefined }),
    );
    expect(result.headerMessageId).not.toMatch(/^<dsn\./);
  });
});
