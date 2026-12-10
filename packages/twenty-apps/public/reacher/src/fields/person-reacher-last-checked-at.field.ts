import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { PERSON_FIELD_IDS } from 'src/constants/universal-identifiers';
import { VERIFICATION_FIELDS } from 'src/constants/verification-fields';

const FIELD = VERIFICATION_FIELDS.lastCheckedAt;

export default defineField({
  universalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.DATE_TIME,
  name: FIELD.name,
  label: FIELD.label,
  description: FIELD.description,
  icon: FIELD.icon,
  isNullable: true,
  isAuditLogged: false,
});
