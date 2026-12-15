import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.bestPracticesScore,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteoneBestPracticesScore',
  label: 'SiteOne best practices',
  description: 'SiteOne best practices score (0-10).',
  icon: 'IconChecklist',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
