import {
  defineCommandMenuItem,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineCommandMenuItem({
  universalIdentifier: UI_IDS.findCompaniesCommandMenuItem,
  label: 'Find companies with Firecrawl',
  shortLabel: 'Find companies',
  isPinned: false,
  availabilityType: 'GLOBAL_OBJECT_CONTEXT',
  availabilityObjectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  frontComponentUniversalIdentifier: UI_IDS.findCompaniesFrontComponent,
});
