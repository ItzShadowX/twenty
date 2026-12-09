import {
  CommunicationChannelKind,
  ConnectedAccountProvider,
  EmailOperation,
  MessageChannelType,
} from 'twenty-shared/types';
import {
  canConnectedAccountPerformEmailOperation,
  isDefined,
} from 'twenty-shared/utils';

import { type SelectedRotationSender } from 'src/engine/metadata-modules/communication-rotation-group/types/rotation-selection.type';
import { type MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';

export const isChannelCompatibleWithKind = (
  channel: MessageChannelEntity,
  channelKind: CommunicationChannelKind,
): boolean => {
  const connectedAccount = channel.connectedAccount;

  if (!isDefined(connectedAccount)) {
    return false;
  }

  switch (channelKind) {
    case CommunicationChannelKind.EMAIL:
      if (channel.type === MessageChannelType.EMAIL_GROUP) {
        return true;
      }

      if (channel.type === MessageChannelType.EMAIL) {
        return canConnectedAccountPerformEmailOperation({
          connectedAccount,
          operation: EmailOperation.SEND,
        });
      }

      return false;

    case CommunicationChannelKind.LINKEDIN:
      return (
        channel.type === MessageChannelType.APP &&
        connectedAccount.provider === ConnectedAccountProvider.LINKEDIN
      );

    case CommunicationChannelKind.WHATSAPP:
    case CommunicationChannelKind.CALLS:
      return false;

    default:
      return false;
  }
};

export const buildResolvedSenderFromChannel = (
  channel: MessageChannelEntity,
): SelectedRotationSender => {
  const connectedAccount = channel.connectedAccount;
  const displayName = channel.displayName ?? connectedAccount.name ?? null;

  if (channel.type === MessageChannelType.EMAIL_GROUP) {
    const handle = connectedAccount.handle;

    return {
      senderType: 'EMAIL_GROUP',
      messageChannelId: channel.id,
      connectedAccountId: channel.connectedAccountId,
      fromAddress: handle,
      displayName,
      senderKey: `email_group:${handle.toLowerCase()}`,
    };
  }

  if (connectedAccount.provider === ConnectedAccountProvider.LINKEDIN) {
    return {
      senderType: 'LINKEDIN_CHANNEL',
      messageChannelId: channel.id,
      connectedAccountId: channel.connectedAccountId,
      fromAddress: null,
      displayName,
      senderKey: `linkedin_channel:${channel.id}`,
    };
  }

  return {
    senderType: 'CONNECTED_ACCOUNT',
    messageChannelId: channel.id,
    connectedAccountId: channel.connectedAccountId,
    fromAddress: connectedAccount.handle,
    displayName,
    senderKey: `connected_account:${channel.connectedAccountId}`,
  };
};
