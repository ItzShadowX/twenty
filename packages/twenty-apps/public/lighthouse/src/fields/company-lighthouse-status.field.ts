import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { AUDIT_STATUS_OPTIONS } from 'src/constants/select-options';
import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.status,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.SELECT,
  name: 'lighthouseStatus',
  label: 'Lighthouse status',
  description: 'State of the latest Lighthouse audit.',
  icon: 'IconProgress',
  options: [...AUDIT_STATUS_OPTIONS],
});
