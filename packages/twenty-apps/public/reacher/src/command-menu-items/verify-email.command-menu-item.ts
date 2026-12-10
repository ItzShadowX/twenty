import {
  defineCommandMenuItem,
  isSelectAll,
  objectMetadataItem,
  someEquals,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

// Shown where the verification fields exist: People, plus the custom objects
// turned on in Settings, whose identifiers are unknown at build time.
// The expression is compiled from source text, so the field name is a literal.
export default defineCommandMenuItem({
  universalIdentifier: UI_IDS.verifyCommandMenuItem,
  label: 'Verify email',
  shortLabel: 'Verify email',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  conditionalAvailabilityExpression:
    !isSelectAll &&
    someEquals(
      objectMetadataItem.readableFields,
      'name',
      'reacherStatus',
    ),
  frontComponentUniversalIdentifier: UI_IDS.verifyCommandFrontComponent,
});
