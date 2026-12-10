import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { PERSON_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: PERSON_FIELD_IDS.sourceUrl,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.TEXT,
  name: 'firecrawlSourceUrl',
  label: 'Found on',
  description: 'Web page where Firecrawl found this person.',
  icon: 'IconWorld',
});
