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
  universalIdentifier: PDL_VIEW_UNIVERSAL_IDENTIFIERS.enrichedPeople,
  name: 'Enriched by PDL',
  objectUniversalIdentifier: PERSON.universalIdentifier,
  icon: 'IconSparkles',
  position: 20,
  fields: [
    {
      universalIdentifier: '91670fa6-c066-470d-9350-a5f86032e78f',
      fieldMetadataUniversalIdentifier: PERSON.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '4e940927-5587-4380-b1d5-32936880c85f',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.jobTitle.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '4eaead33-1e75-41bf-a029-cf3110ff4e2e',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.company.universalIdentifier,
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'b300d4eb-2175-4cfa-ad56-076b8778ee51',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlSeniority,
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '427255af-9c85-48ed-a082-b3d1923cedf8',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlJobRole,
      position: 4,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'dc66f6df-a62d-41b5-a81b-162034f0cf7f',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlIndustry,
      position: 5,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: 'e5ad4d8b-e7d8-4ba7-8a80-2682b043d818',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlYearsExperience,
      position: 6,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '9ba258ab-97e1-4019-8e4b-ad896b248a3c',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlLocation,
      position: 7,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '34dc26ad-bc71-4bcb-b036-bb98995baea1',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.emails.universalIdentifier,
      position: 8,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '0b96fa21-a9cf-427a-b11f-901585e14b6f',
      fieldMetadataUniversalIdentifier:
        PERSON.fields.linkedinLink.universalIdentifier,
      position: 9,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'be82f62b-bda3-4fec-9e47-ab22c2bf0e7d',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlLastEnrichedAt,
      position: 10,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '40290bd1-e14c-4015-8738-ec2674deb6e2',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlEnrichmentStatus,
      operand: 'IS',
      value: ['MATCHED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '47a605e0-522e-48c6-afec-d560d8e411b5',
      fieldMetadataUniversalIdentifier: PDL_PERSON.pdlLastEnrichedAt,
      direction: 'DESC',
    },
  ],
});
