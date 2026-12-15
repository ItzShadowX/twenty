import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.seoScore,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteoneSeoScore',
  label: 'SiteOne SEO',
  description: 'SiteOne SEO score (0-10).',
  icon: 'IconSearch',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
