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
  universalIdentifier: PDL_VIEW_UNIVERSAL_IDENTIFIERS.companyEnrichmentIssues,
  name: 'PDL enrichment issues',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconAlertTriangle',
  position: 21,
  fields: [
    {
      universalIdentifier: 'a4ca4e22-5850-4754-bbea-09aebfe4fe8b',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '5319ac73-ab4c-4df7-b6fd-7eedda84858b',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'a093ddaa-1b7c-4b9a-ab51-cdf5fc172f7c',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.linkedinLink.universalIdentifier,
      position: 2,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'edad8ee9-e3ae-4cbd-9ad5-b126b936f535',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlEnrichmentStatus,
      position: 3,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: '16108cb1-b373-40c9-9e11-1144afb3553a',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlLastEnrichedAt,
      position: 4,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '4c25ace7-e4cc-4ce5-a70f-0529f1fdd797',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlEnrichmentStatus,
      operand: 'IS',
      value: ['NOT_FOUND', 'ERROR'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '482b53f4-f22b-4151-93cf-b2371496e240',
      fieldMetadataUniversalIdentifier: PDL_COMPANY.pdlLastEnrichedAt,
      direction: 'DESC',
    },
  ],
});
