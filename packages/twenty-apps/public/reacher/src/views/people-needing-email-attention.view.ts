import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  PERSON_FIELD_IDS,
  VIEW_IDS,
} from 'src/constants/universal-identifiers';

const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: VIEW_IDS.needsAttentionView,
  name: 'Emails needing attention',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  icon: 'IconMailExclamation',
  position: 10,
  fields: [
    {
      universalIdentifier: VIEW_IDS.viewFieldName,
      fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: VIEW_IDS.viewFieldEmails,
      fieldMetadataUniversalIdentifier: PERSON.fields.emails.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: VIEW_IDS.viewFieldStatus,
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.status,
      position: 2,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: VIEW_IDS.viewFieldReason,
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.reason,
      position: 3,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: VIEW_IDS.viewFieldLastCheckedAt,
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
      position: 4,
      isVisible: true,
      size: 170,
    },
  ],
  filters: [
    {
      universalIdentifier: VIEW_IDS.viewFilterStatus,
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.status,
      operand: 'IS',
      value: ['RISKY', 'INVALID', 'ERROR'],
    },
  ],
  sorts: [
    {
      universalIdentifier: VIEW_IDS.viewSortLastCheckedAt,
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
      direction: 'DESC',
    },
  ],
});
