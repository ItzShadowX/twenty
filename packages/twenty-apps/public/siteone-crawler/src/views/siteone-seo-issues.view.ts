import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  VIEW_IDS,
} from 'src/constants/universal-identifiers';

const COMPANY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company;

export default defineView({
  universalIdentifier: VIEW_IDS.seoIssues,
  name: 'SEO issues',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconSearch',
  position: 22,
  fields: [
    {
      universalIdentifier: 'c0443381-2245-4fde-bfe8-3ffdca6c4794',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'f22b089b-ef26-4627-af54-5f13f4f980e7',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '4e794320-ac4a-45bc-ac36-1dbbdf1d9862',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.seoScore,
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'e5750748-2e20-43d6-a0f1-4ffe231f3df7',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.qualityScore,
      position: 3,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'fa7cb7e0-582d-4b9f-ae6a-b95d92c7434f',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.insights,
      position: 4,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: 'a9bf7b8c-a462-4119-8166-f73287724ab7',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.crawledAt,
      position: 5,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: 'b10a3b32-a348-45e8-833e-94df0221c1c0',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.seoScore,
      operand: 'LESS_THAN_OR_EQUAL',
      value: '7',
    },
  ],
  sorts: [
    {
      universalIdentifier: '10fd08d7-04fd-4103-a107-a1ca5842edb3',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.seoScore,
      direction: 'ASC',
    },
  ],
});
