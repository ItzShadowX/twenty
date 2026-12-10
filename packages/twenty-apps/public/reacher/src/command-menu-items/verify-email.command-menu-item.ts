import { defineCommandMenuItem, isSelectAll } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

// No object restriction: custom objects are enabled at runtime, and the
// route explains when the current object is not turned on.
export default defineCommandMenuItem({
  universalIdentifier: UI_IDS.verifyCommandMenuItem,
  label: 'Verify email',
  shortLabel: 'Verify email',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  conditionalAvailabilityExpression: !isSelectAll,
  frontComponentUniversalIdentifier: UI_IDS.verifyCommandFrontComponent,
});
