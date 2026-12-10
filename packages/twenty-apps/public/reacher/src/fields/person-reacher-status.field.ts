import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  PERSON_FIELD_IDS,
  PERSON_STATUS_OPTION_IDS,
} from 'src/constants/universal-identifiers';
import {
  VERIFICATION_FIELDS,
  VERIFICATION_STATUS_OPTIONS,
} from 'src/constants/verification-fields';

const FIELD = VERIFICATION_FIELDS.status;

export default defineField({
  universalIdentifier: PERSON_FIELD_IDS.status,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.SELECT,
  name: FIELD.name,
  label: FIELD.label,
  description: FIELD.description,
  icon: FIELD.icon,
  isNullable: true,
  isAuditLogged: false,
  options: VERIFICATION_STATUS_OPTIONS.map((option) => ({
    id: PERSON_STATUS_OPTION_IDS[option.value],
    ...option,
  })),
});
