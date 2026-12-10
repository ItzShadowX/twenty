import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  BUSINESS_MODEL_OPTIONS,
  COMPANY_FIELD_IDS,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.businessModel,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.SELECT,
  name: 'firecrawlBusinessModel',
  label: 'Business model',
  description: 'Who the company sells to, read from its website by Firecrawl.',
  icon: 'IconUsersGroup',
  options: [...BUSINESS_MODEL_OPTIONS],
});
