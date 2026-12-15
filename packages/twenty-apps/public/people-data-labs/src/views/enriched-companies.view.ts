import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  PDL_FIELD_UNIVERSAL_IDENTIFIERS,
  PDL_VIEW_UNIVERSAL_IDENTIFIERS,
} from 'src/constants/universal-identifiers';

const COMPANY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company;
const PDL_COMPANY = PDL_FIELD_UNIVERSAL_IDENTIFIERS.company;

export default defineView({
  universalIdentifier: PDL_VIEW_UNIVERSAL_IDENTIFIERS.enrichedCompanies,
  name: 'Enriched by PDL',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconSparkles',
  position: 20,
  fields: [
    {
      universalIdentifier: 'cf027e78-60c2-48b6-80bc-f4d98afe1ffc',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '0422d8bc-6f5d-4804-bd42-716149984939',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'ae88b7dc-961c-46ab-ac98-c6ef4bbbe400',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlIndustry,
      position: 2,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '23e3305f-a7d5-4200-ad2b-1b4fc8930817',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlSizeRange,
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '477ccb9d-9a54-44a7-a19d-9c9a5dbb441f',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlEmployeeCount,
      position: 4,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '93fa0d19-4ceb-472c-b314-760c44cfb9d0',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlFoundedYear,
      position: 5,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'da0330c2-548b-4b4b-97cf-8e35c66976cb',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlLatestFundingStage,
      position: 6,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '612c0fb2-066a-49f1-a002-49af057af6e0',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlTotalFunding,
      position: 7,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'b89cd0dc-e52a-4839-a7ab-0d3ce695260a',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlLocationMetro,
      position: 8,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'f78e3e58-d542-4ae1-afb3-b6d9d1532fdc',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlHeadline,
      position: 9,
      isVisible: true,
      size: 300,
    },
    {
      universalIdentifier: '04168757-7f63-467c-8110-0585d9c858ab',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlLastEnrichedAt,
      position: 10,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: 'cbfc551e-0771-4c08-8e2c-b7e8e86576e5',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlEnrichmentStatus,
      operand: 'IS',
      value: ['MATCHED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '3bd01180-f70a-4865-b6f8-fce4124443dd',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlLastEnrichedAt,
      direction: 'DESC',
    },
  ],
});
