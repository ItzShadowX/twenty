import { MessageChannelType } from 'twenty-shared/types';

import { buildCampaignReplySenderKeys } from 'src/modules/emailing/sequence/utils/build-campaign-reply-sender-keys.util';

describe('buildCampaignReplySenderKeys', () => {
  it('should match the mailbox that received the message and its addressees', () => {
    expect(
      buildCampaignReplySenderKeys({
        channelType: 'EMAIL',
        messageChannel: {
          id: 'channel-id',
          type: MessageChannelType.EMAIL,
          handle: 'rep@example.com',
          connectedAccountId: 'account-id',
        },
        recipientHandles: ['Sales@Example.com'],
      }),
    ).toEqual([
      'connected_account:account-id',
      'email_group:sales@example.com',
    ]);
  });

  it('should include the group address of an email group channel', () => {
    expect(
      buildCampaignReplySenderKeys({
        channelType: 'EMAIL',
        messageChannel: {
          id: 'channel-id',
          type: MessageChannelType.EMAIL_GROUP,
          handle: 'sales@example.com',
          connectedAccountId: null,
        },
        recipientHandles: [],
      }),
    ).toEqual(['email_group:sales@example.com']);
  });

  it('should match only the LinkedIn channel for LinkedIn messages', () => {
    expect(
      buildCampaignReplySenderKeys({
        channelType: 'LINKEDIN',
        messageChannel: {
          id: 'channel-id',
          type: MessageChannelType.APP,
          handle: 'rep',
          connectedAccountId: 'account-id',
        },
        recipientHandles: ['someone'],
      }),
    ).toEqual(['linkedin_channel:channel-id']);
  });
});
