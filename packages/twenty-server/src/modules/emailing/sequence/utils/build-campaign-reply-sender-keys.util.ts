import { isNonEmptyString } from '@sniptt/guards';
import { MessageChannelType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

// The sender keys a message could be answering: the mailbox that imported it,
// and any group address it was written to.
export const buildCampaignReplySenderKeys = ({
  channelType,
  messageChannel,
  recipientHandles,
}: {
  channelType: 'EMAIL' | 'LINKEDIN';
  messageChannel: {
    id: string;
    type: MessageChannelType;
    handle: string | null;
    connectedAccountId: string | null;
  };
  recipientHandles: string[];
}): string[] => {
  if (channelType === 'LINKEDIN') {
    return [`linkedin_channel:${messageChannel.id}`];
  }

  const groupAddresses = [
    ...recipientHandles,
    ...(messageChannel.type === MessageChannelType.EMAIL_GROUP &&
    isDefined(messageChannel.handle)
      ? [messageChannel.handle]
      : []),
  ]
    .map((handle) => handle.trim().toLowerCase())
    .filter(isNonEmptyString);

  return [
    ...(isDefined(messageChannel.connectedAccountId)
      ? [`connected_account:${messageChannel.connectedAccountId}`]
      : []),
    ...new Set(groupAddresses.map((address) => `email_group:${address}`)),
  ];
};
