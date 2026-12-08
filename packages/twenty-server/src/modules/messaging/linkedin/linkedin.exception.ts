import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

import {
  appendCommonExceptionCode,
  CustomException,
} from 'src/utils/custom-exception';

export const LinkedInChannelExceptionCode = appendCommonExceptionCode({
  INVALID_COOKIES: 'INVALID_COOKIES',
  CHECKPOINT_REQUIRED: 'CHECKPOINT_REQUIRED',
  RATE_LIMITED: 'RATE_LIMITED',
  PROXY_ERROR: 'PROXY_ERROR',
  CHANNEL_PAUSED: 'CHANNEL_PAUSED',
  CHANNEL_NOT_FOUND: 'CHANNEL_NOT_FOUND',
  DUPLICATE_CHANNEL: 'DUPLICATE_CHANNEL',
  RECIPIENT_NOT_FOUND: 'RECIPIENT_NOT_FOUND',
  INVALID_INPUT: 'INVALID_INPUT',
  API_ERROR: 'API_ERROR',
} as const);

const getDefaultUserFriendlyMessage = (
  code: keyof typeof LinkedInChannelExceptionCode,
): MessageDescriptor => {
  switch (code) {
    case LinkedInChannelExceptionCode.INVALID_COOKIES:
      return msg`Your LinkedIn session has expired or is invalid. Sign in with LinkedIn again to reconnect.`;
    case LinkedInChannelExceptionCode.CHECKPOINT_REQUIRED:
      return msg`LinkedIn requested a security check on this account. The channel has been paused automatically — sign in with LinkedIn again to complete verification and resume.`;
    case LinkedInChannelExceptionCode.RATE_LIMITED:
      return msg`LinkedIn rate limit reached for this account. Please wait before sending more messages.`;
    case LinkedInChannelExceptionCode.PROXY_ERROR:
      return msg`Could not connect through the configured proxy URL. Please verify the proxy host, port, and credentials.`;
    case LinkedInChannelExceptionCode.CHANNEL_PAUSED:
      return msg`This LinkedIn channel is paused or requires reconnection before sending messages.`;
    case LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND:
      return msg`LinkedIn channel not found.`;
    case LinkedInChannelExceptionCode.DUPLICATE_CHANNEL:
      return msg`This LinkedIn account is already connected in this workspace.`;
    case LinkedInChannelExceptionCode.RECIPIENT_NOT_FOUND:
      return msg`Could not find a valid LinkedIn profile for this recipient.`;
    case LinkedInChannelExceptionCode.INVALID_INPUT:
      return msg`Invalid LinkedIn channel settings.`;
    default:
      return msg`Could not communicate with LinkedIn right now. Please try again later.`;
  }
};

export class LinkedInChannelException extends CustomException<
  keyof typeof LinkedInChannelExceptionCode
> {
  readonly shouldTripCircuitBreaker: boolean;
  readonly retryAfterMs?: number;

  constructor(
    message: string,
    code: keyof typeof LinkedInChannelExceptionCode,
    options: {
      userFriendlyMessage?: MessageDescriptor;
      shouldTripCircuitBreaker?: boolean;
      retryAfterMs?: number;
    } = {},
  ) {
    super(message, code, {
      userFriendlyMessage:
        options.userFriendlyMessage ?? getDefaultUserFriendlyMessage(code),
    });
    this.shouldTripCircuitBreaker = options.shouldTripCircuitBreaker ?? false;
    this.retryAfterMs = options.retryAfterMs;
  }
}
