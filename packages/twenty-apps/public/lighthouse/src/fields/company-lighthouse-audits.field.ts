import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  AUDIT_FIELD_IDS,
  AUDIT_OBJECT_ID,
  COMPANY_FIELD_IDS,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.audits,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.RELATION,
  name: 'lighthouseAudits',
  label: 'Lighthouse audits',
  description: 'Lighthouse audits of the company website.',
  icon: 'IconGauge',
  relationTargetObjectMetadataUniversalIdentifier: AUDIT_OBJECT_ID,
  relationTargetFieldMetadataUniversalIdentifier: AUDIT_FIELD_IDS.company,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
