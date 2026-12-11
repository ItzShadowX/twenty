import { isDefined } from 'twenty-shared/utils';

import { LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS } from 'src/database/commands/upgrade-version-command/utils/legacy-message-campaign-command-menu-items.constant';
import { type FlatCommandMenuItem } from 'src/engine/metadata-modules/flat-command-menu-item/types/flat-command-menu-item.type';

const LEGACY_EXPRESSION =
  'numberOfSelectedRecords >= 1 and everyEquals(selectedRecords, "status", "DRAFT") and noneDefined(selectedRecords, "deletedAt")';

const SEND_COMMAND_KEYS = [
  'sendMessageCampaign',
  'sendMessageCampaignTest',
] as const;

export const buildSendMessageCampaignAvailabilityUpdates = ({
  flatCommandMenuItemByUniversalIdentifier,
  now,
}: {
  flatCommandMenuItemByUniversalIdentifier: Record<
    string,
    FlatCommandMenuItem | undefined
  >;
  now: string;
}): FlatCommandMenuItem[] => {
  const updates: FlatCommandMenuItem[] = [];

  for (const commandKey of SEND_COMMAND_KEYS) {
    const standardCommandMenuItem =
      LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS[commandKey];
    const existingCommandMenuItem =
      flatCommandMenuItemByUniversalIdentifier[
        standardCommandMenuItem.universalIdentifier
      ];

    if (!isDefined(existingCommandMenuItem)) {
      continue;
    }

    if (
      existingCommandMenuItem.conditionalAvailabilityExpression !==
      LEGACY_EXPRESSION
    ) {
      continue;
    }

    updates.push({
      ...existingCommandMenuItem,
      conditionalAvailabilityExpression:
        standardCommandMenuItem.conditionalAvailabilityExpression,
      updatedAt: now,
    });
  }

  return updates;
};
