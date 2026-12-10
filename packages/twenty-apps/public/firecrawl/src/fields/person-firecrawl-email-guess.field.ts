import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { PERSON_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: PERSON_FIELD_IDS.emailGuess,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.TEXT,
  name: 'firecrawlEmailGuess',
  label: 'Email (guessed)',
  description:
    'Likely email address based on the address pattern seen on the company website. Verify before use.',
  icon: 'IconMailQuestion',
});
