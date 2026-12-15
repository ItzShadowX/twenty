import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  RELATION_AND_STANDARD_FIELD_IDS,
  VIEW_AND_NAV_IDS,
} from 'src/constants/universal-identifiers';

const COMPANY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company;

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.firecrawlProfilesView,
  name: 'Firecrawl profiles',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconFlame',
  position: 10,
  fields: [
    {
      universalIdentifier: 'a8c9b443-340f-48e2-8eb6-d6cb7592892c',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'd5ac4c81-de2a-414f-9f41-19e6393d1617',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '89f0ccd1-b712-4daf-83bf-9469c20b75bd',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.industry,
      position: 2,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '7cc331c7-76b8-4811-ba95-3267c100ec16',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.businessModel,
      position: 3,
      isVisible: true,
      size: 130,
    },
    {
      universalIdentifier: '927c294a-4e71-4c4d-a3ad-c4faf024ab99',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.pricingModel,
      position: 4,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'c3e8af71-ddc2-4c59-a40a-d8cb619324fb',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.employeeCount,
      position: 5,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'd05a83b7-ab90-49db-a3b5-9b44890a2dec',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.headquarters,
      position: 6,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '958f2d41-f260-455e-adaa-2393775942e9',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.foundedYear,
      position: 7,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'd0659ebb-3ef1-4afd-aa81-3bfeb3e99938',
      fieldMetadataUniversalIdentifier:
        RELATION_AND_STANDARD_FIELD_IDS.companyFirecrawlSummary,
      position: 8,
      isVisible: true,
      size: 320,
    },
    {
      universalIdentifier: 'eb0212e6-8684-4839-b3bf-b07dc497000c',
      fieldMetadataUniversalIdentifier:
        RELATION_AND_STANDARD_FIELD_IDS.companyFirecrawlLastScrapedAt,
      position: 9,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: 'dd226e3e-31ac-478d-825b-cd864c275007',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.enrichmentStatus,
      operand: 'IS',
      value: ['COMPLETED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: 'e33fe3e8-2478-4175-b5fe-9d4dbd7d8729',
      fieldMetadataUniversalIdentifier:
        RELATION_AND_STANDARD_FIELD_IDS.companyFirecrawlLastScrapedAt,
      direction: 'DESC',
    },
  ],
});
