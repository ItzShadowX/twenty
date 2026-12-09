import { Catch, type ExceptionFilter } from '@nestjs/common';

import {
  ConflictError,
  InternalServerError,
  NotFoundError,
  UserInputError,
} from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import {
  CommunicationRotationGroupException,
  CommunicationRotationGroupExceptionCode,
} from 'src/engine/metadata-modules/communication-rotation-group/communication-rotation-group.exception';

@Catch(CommunicationRotationGroupException)
export class CommunicationRotationGroupGraphqlApiExceptionFilter
  implements ExceptionFilter
{
  catch(exception: CommunicationRotationGroupException) {
    switch (exception.code) {
      case CommunicationRotationGroupExceptionCode.ROTATION_GROUP_NOT_FOUND:
        throw new NotFoundError(exception);
      case CommunicationRotationGroupExceptionCode.DUPLICATE_ROTATION_GROUP_NAME:
      case CommunicationRotationGroupExceptionCode.DUPLICATE_MEMBER:
        throw new ConflictError(exception);
      case CommunicationRotationGroupExceptionCode.INVALID_CHANNEL_FOR_GROUP:
      case CommunicationRotationGroupExceptionCode.NO_ELIGIBLE_ACCOUNT:
      case CommunicationRotationGroupExceptionCode.INVALID_INPUT:
        throw new UserInputError(exception);
      default:
        throw new InternalServerError(exception);
    }
  }
}
