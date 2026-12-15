import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  AUDIT_FIELD_IDS,
  AUDIT_OBJECT_ID,
  COMPANY_FIELD_IDS,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: AUDIT_FIELD_IDS.company,
  objectUniversalIdentifier: AUDIT_OBJECT_ID,
  type: FieldType.RELATION,
  name: 'company',
  label: 'Company',
  description: 'Company whose website was audited.',
  icon: 'IconBuildingSkyscraper',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.audits,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.CASCADE,
    joinColumnName: 'companyId',
  },
});
