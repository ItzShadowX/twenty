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
  position: 11,
  fields: [
    {
      universalIdentifier: '33308590-f3e1-482b-a7b4-38d5ebe9f4bf',
      fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '0e2b7e67-41b2-4855-87aa-8a18875fad87',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.emails.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '3fe7f52c-8913-4670-bf4c-7f79fbf9b2ed',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.company.universalIdentifier,
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '32d1046d-5935-455c-a2df-46f3837dcc36',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.status,
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '424dd83d-624d-4d37-9a15-d484d3dac4d2',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.reason,
      position: 4,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: '6f54b5d5-6aa0-44f2-867b-725868bc5b4e',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.isCatchAll,
      position: 5,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '355849dc-1413-4b4b-af91-63bfb9e51c18',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.isDisposable,
      position: 6,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'd674e6c2-04c6-4fd5-8ea6-2ed842c7031d',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.isRoleAccount,
      position: 7,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '0a1e09b7-ad4f-4361-b76b-41d022d0db20',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
      position: 8,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '74f526c9-a5b8-4551-b782-fc777820f4ad',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.status,
      operand: 'IS',
      value: ['RISKY', 'INVALID', 'ERROR'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '3f8951e3-cc93-4b54-b622-3d637c51c19f',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
      direction: 'DESC',
    },
  ],
});
