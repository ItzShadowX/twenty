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
  name: 'lighthouseSeoScore',
  label: 'Lighthouse SEO',
  description: 'Lighthouse SEO score of the website (0-100).',
  icon: 'IconSearch',
  universalSettings: { dataType: NumberDataType.INT, decimals: 0 },
});
