import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.accessibilityScore,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteoneAccessibilityScore',
  label: 'SiteOne accessibility',
  description: 'SiteOne accessibility score (0-10).',
  icon: 'IconAccessible',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
