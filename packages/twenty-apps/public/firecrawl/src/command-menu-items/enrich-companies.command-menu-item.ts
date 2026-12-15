import {
  defineCommandMenuItem,
  isSelectAll,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineCommandMenuItem({
  universalIdentifier: UI_IDS.enrichCompaniesCommandMenuItem,
  label: 'Enrich with Firecrawl',
  shortLabel: 'Enrich',
  isPinned: false,
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  conditionalAvailabilityExpression: !isSelectAll,
  frontComponentUniversalIdentifier: UI_IDS.enrichCompaniesFrontComponent,
});
