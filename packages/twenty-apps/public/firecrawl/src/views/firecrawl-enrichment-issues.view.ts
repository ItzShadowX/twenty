import {
  defineView,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  VIEW_AND_NAV_IDS,
} from 'src/constants/universal-identifiers';

const COMPANY = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company;

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.firecrawlEnrichmentIssuesView,
  name: 'Firecrawl enrichment issues',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconAlertTriangle',
  position: 11,
  fields: [
    {
      universalIdentifier: '9f5cc727-98cc-4fd6-b14b-71bcbd927362',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'd7dcf1dd-2cbe-496c-96bd-19ce1bd00337',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '5b301492-04ef-44a3-a848-bf392e83dd6c',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.enrichmentStatus,
      position: 2,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '4ae56116-d3ae-44c5-bdf9-aa9ba2257845',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.enrichmentError,
      position: 3,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: 'fc076111-e5f8-4ba5-88c1-2e6d21516e2b',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.updatedAt.universalIdentifier,
      position: 4,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: 'b20cf31b-8bbe-4a89-8801-da7e5802a3cd',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.enrichmentStatus,
      operand: 'IS',
      value: ['FAILED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '23cb85b7-5888-4973-85e6-dbf570536dc7',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.updatedAt.universalIdentifier,
      direction: 'DESC',
    },
  ],
});
