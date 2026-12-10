import {
  defineCommandMenuItem,
  isSelectAll,
  objectMetadataItem,
  someEquals,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

// Checked against fields rather than object names, since custom objects get
// verification at runtime as soon as they have an email field.
export default defineCommandMenuItem({
  universalIdentifier: UI_IDS.verifyCommandMenuItem,
  label: 'Verify email',
  shortLabel: 'Verify email',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  conditionalAvailabilityExpression:
    !isSelectAll &&
    someEquals(objectMetadataItem.readableFields, 'type', 'EMAILS'),
  frontComponentUniversalIdentifier: UI_IDS.verifyCommandFrontComponent,
});
