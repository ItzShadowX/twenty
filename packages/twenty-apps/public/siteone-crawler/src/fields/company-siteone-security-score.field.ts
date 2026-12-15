import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.securityScore,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteoneSecurityScore',
  label: 'SiteOne security',
  description: 'SiteOne security score (0-10).',
  icon: 'IconShieldCheck',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
