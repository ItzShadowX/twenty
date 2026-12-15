import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.qualityScore,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteoneQualityScore',
  label: 'SiteOne quality',
  description: 'Overall SiteOne website quality score (0-10).',
  icon: 'IconSitemap',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
