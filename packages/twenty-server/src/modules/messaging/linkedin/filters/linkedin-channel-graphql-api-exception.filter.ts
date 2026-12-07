import { Catch, type ExceptionFilter } from '@nestjs/common';

import {
  ConflictError,
  InternalServerError,
  NotFoundError,
  UserInputError,
} from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';

@Catch(LinkedInChannelException)
export class LinkedInChannelGraphqlApiExceptionFilter
  implements ExceptionFilter
{
  catch(exception: LinkedInChannelException) {
    switch (exception.code) {
      case LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND:
        throw new NotFoundError(exception);
      case LinkedInChannelExceptionCode.DUPLICATE_CHANNEL:
        throw new ConflictError(exception);
      case LinkedInChannelExceptionCode.INVALID_COOKIES:
      case LinkedInChannelExceptionCode.CHECKPOINT_REQUIRED:
      case LinkedInChannelExceptionCode.RATE_LIMITED:
      case LinkedInChannelExceptionCode.PROXY_ERROR:
      case LinkedInChannelExceptionCode.CHANNEL_PAUSED:
      case LinkedInChannelExceptionCode.RECIPIENT_NOT_FOUND:
      case LinkedInChannelExceptionCode.INVALID_INPUT:
        throw new UserInputError(exception);
      default:
        throw new InternalServerError(exception);
    }
  }
}
