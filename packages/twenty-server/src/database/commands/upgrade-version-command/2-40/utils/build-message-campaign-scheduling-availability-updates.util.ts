import { isDefined } from 'twenty-shared/utils';

import { LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS } from 'src/database/commands/upgrade-version-command/utils/legacy-message-campaign-command-menu-items.constant';
import { type FlatCommandMenuItem } from 'src/engine/metadata-modules/flat-command-menu-item/types/flat-command-menu-item.type';

const COMMANDS_TO_WIDEN = [
  {
    standardCommandMenuItem:
      LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS.cancelMessageCampaign,
    preSchedulingExpression:
      'numberOfSelectedRecords == 1 and everyEquals(selectedRecords, "status", "SENDING") and noneDefined(selectedRecords, "deletedAt") and featureFlags.IS_EMAIL_GROUP_ENABLED',
  },
  {
    standardCommandMenuItem:
      LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS.sendMessageCampaignTest,
    preSchedulingExpression:
      'numberOfSelectedRecords == 1 and everyEquals(selectedRecords, "status", "DRAFT") and noneDefined(selectedRecords, "deletedAt") and featureFlags.IS_EMAIL_GROUP_ENABLED',
  },
  {
    standardCommandMenuItem:
      LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS.sendMessageCampaign,
    preSchedulingExpression:
      'numberOfSelectedRecords == 1 and everyEquals(selectedRecords, "status", "DRAFT") and noneDefined(selectedRecords, "deletedAt") and featureFlags.IS_EMAIL_GROUP_ENABLED',
  },
];

export const buildMessageCampaignSchedulingAvailabilityUpdates = ({
  flatCommandMenuItemByUniversalIdentifier,
  now,
}: {
  flatCommandMenuItemByUniversalIdentifier: Record<
    string,
    FlatCommandMenuItem | undefined
  >;
  now: string;
}): FlatCommandMenuItem[] =>
  COMMANDS_TO_WIDEN.flatMap(
    ({ standardCommandMenuItem, preSchedulingExpression }) => {
      const existingCommandMenuItem =
        flatCommandMenuItemByUniversalIdentifier[
          standardCommandMenuItem.universalIdentifier
        ];

      if (!isDefined(existingCommandMenuItem)) {
        return [];
      }

      if (
        existingCommandMenuItem.conditionalAvailabilityExpression !==
        preSchedulingExpression
      ) {
        return [];
      }

      return [
        {
          ...existingCommandMenuItem,
          conditionalAvailabilityExpression:
            standardCommandMenuItem.conditionalAvailabilityExpression,
          updatedAt: now,
        },
      ];
    },
  );
