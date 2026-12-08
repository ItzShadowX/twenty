import { msg } from '@lingui/core/macro';

import {
  EmailingDomainException,
  EmailingDomainExceptionCode,
} from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';

export const buildCampaignHasSequenceException = (campaignId: string) =>
  new EmailingDomainException(
    `Campaign ${campaignId} is built as a sequence; its subject and body are no longer what gets sent`,
    EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
    {
      userFriendlyMessage: msg`This campaign is built in the sequence editor. Edit and launch it from the campaign page.`,
    },
  );
