import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.performanceScore,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteonePerformanceScore',
  label: 'SiteOne performance',
  description: 'SiteOne performance score (0-10).',
  icon: 'IconGauge',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
