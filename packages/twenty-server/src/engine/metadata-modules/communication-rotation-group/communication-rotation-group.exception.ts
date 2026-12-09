import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { assertUnreachable } from 'twenty-shared/utils';

import { CustomException } from 'src/utils/custom-exception';

export enum CommunicationRotationGroupExceptionCode {
  ROTATION_GROUP_NOT_FOUND = 'ROTATION_GROUP_NOT_FOUND',
  DUPLICATE_ROTATION_GROUP_NAME = 'DUPLICATE_ROTATION_GROUP_NAME',
  INVALID_CHANNEL_FOR_GROUP = 'INVALID_CHANNEL_FOR_GROUP',
  DUPLICATE_MEMBER = 'DUPLICATE_MEMBER',
  NO_ELIGIBLE_ACCOUNT = 'NO_ELIGIBLE_ACCOUNT',
  INVALID_INPUT = 'INVALID_INPUT',
}

const getRotationGroupExceptionUserFriendlyMessage = (
  code: CommunicationRotationGroupExceptionCode,
): MessageDescriptor => {
  switch (code) {
    case CommunicationRotationGroupExceptionCode.ROTATION_GROUP_NOT_FOUND:
      return msg`Rotation group not found.`;
    case CommunicationRotationGroupExceptionCode.DUPLICATE_ROTATION_GROUP_NAME:
      return msg`A rotation group with this name already exists for this channel.`;
    case CommunicationRotationGroupExceptionCode.INVALID_CHANNEL_FOR_GROUP:
      return msg`One or more selected accounts are not valid for this communication channel.`;
    case CommunicationRotationGroupExceptionCode.DUPLICATE_MEMBER:
      return msg`Duplicate accounts cannot be added to the same rotation group.`;
    case CommunicationRotationGroupExceptionCode.NO_ELIGIBLE_ACCOUNT:
      return msg`No eligible account is currently available in this rotation group.`;
    case CommunicationRotationGroupExceptionCode.INVALID_INPUT:
      return msg`Invalid rotation group input.`;
    default:
      assertUnreachable(code);
  }
};

export class CommunicationRotationGroupException extends CustomException<CommunicationRotationGroupExceptionCode> {
  constructor(
    message: string,
    code: CommunicationRotationGroupExceptionCode,
    { userFriendlyMessage }: { userFriendlyMessage?: MessageDescriptor } = {},
  ) {
    super(message, code, {
      userFriendlyMessage:
        userFriendlyMessage ??
        getRotationGroupExceptionUserFriendlyMessage(code),
    });
  }
}
