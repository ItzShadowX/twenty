import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  PDL_FIELD_UNIVERSAL_IDENTIFIERS,
  PDL_VIEW_UNIVERSAL_IDENTIFIERS,
} from 'src/constants/universal-identifiers';

const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;
const PDL_PERSON = PDL_FIELD_UNIVERSAL_IDENTIFIERS.person;

export default defineView({
  universalIdentifier: PDL_VIEW_UNIVERSAL_IDENTIFIERS.personEnrichmentIssues,
  name: 'PDL enrichment issues',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  icon: 'IconAlertTriangle',
  position: 21,
  fields: [
    {
      universalIdentifier: '4897f582-dab7-4ea3-97b3-f880b6ca2ebe',
      fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'b65e9af4-37c4-421c-85ac-1fab5e4a0ff2',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.emails.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: 'ed92f2bc-f370-4547-ad0b-8c1950eb74fd',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.linkedinLink.universalIdentifier,
      position: 2,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '9fb1efca-e76b-4643-adb9-f8fa12d7da21',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.company.universalIdentifier,
      position: 3,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '4f5d8dc1-05fd-44f1-9897-b6166da32567',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlEnrichmentStatus,
      position: 4,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '8bee5fbd-3fd7-4843-942c-6fe3d465107f',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlLastEnrichedAt,
      position: 5,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '28547db4-ae2c-426d-bcef-6e44afb5c13a',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlEnrichmentStatus,
      operand: 'IS',
      value: ['NOT_FOUND', 'ERROR'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '7ca5c553-7628-4e78-9efd-acc0feb411f9',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlLastEnrichedAt,
      direction: 'DESC',
    },
  ],
});
