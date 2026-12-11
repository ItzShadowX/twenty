// Frozen copies of the single-message campaign commands removed in 2.72, for older upgrade commands
export const LEGACY_MESSAGE_CAMPAIGN_COMMAND_MENU_ITEMS = {
  sendMessageCampaign: {
    universalIdentifier: 'b08f4ccd-070b-460f-a4b6-6d0c14f1c44d',
    conditionalAvailabilityExpression:
      'numberOfSelectedRecords == 1 and (everyEquals(selectedRecords, "status", "DRAFT") or everyEquals(selectedRecords, "status", "SCHEDULED")) and noneDefined(selectedRecords, "deletedAt")',
  },
  sendMessageCampaignTest: {
    universalIdentifier: 'a6e6fd08-2c75-4d43-8795-1baafbac165e',
    conditionalAvailabilityExpression:
      'numberOfSelectedRecords == 1 and (everyEquals(selectedRecords, "status", "DRAFT") or everyEquals(selectedRecords, "status", "SCHEDULED")) and noneDefined(selectedRecords, "deletedAt")',
  },
  cancelMessageCampaign: {
    universalIdentifier: 'b266ca2d-f6bb-4c45-aace-a44d5099f6af',
    conditionalAvailabilityExpression:
      'numberOfSelectedRecords == 1 and (everyEquals(selectedRecords, "status", "SCHEDULED") or everyEquals(selectedRecords, "status", "SENDING")) and noneDefined(selectedRecords, "deletedAt")',
  },
  emailBlockSettings: {
    universalIdentifier: '5c8a2f41-97be-4f3d-9a46-2f18d17f30a2',
    conditionalAvailabilityExpression:
      'pageType == "RECORD_PAGE" and numberOfSelectedRecords == 1 and everyEquals(selectedRecords, "status", "DRAFT") and noneDefined(selectedRecords, "deletedAt")',
  },
  emailPageStyle: {
    universalIdentifier: 'c1c2d63f-7ec3-46aa-8a79-414cefb42705',
    conditionalAvailabilityExpression:
      'pageType == "RECORD_PAGE" and numberOfSelectedRecords == 1 and everyEquals(selectedRecords, "status", "DRAFT") and noneDefined(selectedRecords, "deletedAt")',
  },
} as const;
