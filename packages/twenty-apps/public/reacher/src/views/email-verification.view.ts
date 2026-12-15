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
  universalIdentifier: VIEW_IDS.emailVerificationView,
  name: 'Email verification',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  icon: 'IconMailCheck',
  position: 10,
  fields: [
    {
      universalIdentifier: '748adec8-3ef1-4f97-a246-e518374f1031',
      fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '7d0b1c9d-6167-4b81-be9d-8a8f575c0068',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.emails.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: 'bfcc3435-c646-4dd1-ad10-a323fed24bad',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.company.universalIdentifier,
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '8f202273-a735-412a-bebf-809ffad0d64c',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.status,
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '41f7aae9-75d3-4093-8507-5caf1b7828cf',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.reason,
      position: 4,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: '10eadbf6-03b1-45fb-af95-0950e2e2a570',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.isCatchAll,
      position: 5,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: '138080fa-458c-4dad-88dc-8aca4136a258',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.isDisposable,
      position: 6,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '525625e0-2895-47ca-b054-ebd45deabbbb',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.isRoleAccount,
      position: 7,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'a196bbaa-3f42-4528-bb25-2c8f13f54f05',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
      position: 8,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '87339961-f7e7-413e-828a-c3b5c666b75e',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.status,
      operand: 'IS_NOT_EMPTY',
      value: '',
    },
  ],
  sorts: [
    {
      universalIdentifier: '2a11a74c-3bd4-4d7d-b5c4-9c2030796aef',
      fieldMetadataUniversalIdentifier: PERSON_FIELD_IDS.lastCheckedAt,
      direction: 'DESC',
    },
  ],
});
