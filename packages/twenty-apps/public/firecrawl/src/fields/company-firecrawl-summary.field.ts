import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { RELATION_AND_STANDARD_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: RELATION_AND_STANDARD_FIELD_IDS.companyFirecrawlSummary,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.TEXT,
  name: 'firecrawlSummary',
  label: 'Firecrawl Summary',
  description: 'Latest website summary captured from the company domain via Firecrawl.',
  icon: 'IconFlame',
});
