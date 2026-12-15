import {
  defineCommandMenuItem,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineCommandMenuItem({
  universalIdentifier: UI_IDS.runAuditCommandMenuItem,
  label: 'Audit website with Lighthouse',
  shortLabel: 'Lighthouse audit',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  frontComponentUniversalIdentifier: UI_IDS.runAuditFrontComponent,
});
