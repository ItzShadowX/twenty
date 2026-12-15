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
  universalIdentifier: VIEW_IDS.auditIssues,
  name: 'Lighthouse audit issues',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconAlertTriangle',
  position: 21,
  fields: [
    {
      universalIdentifier: '97d948c7-89c7-4086-b40a-f21049748fb5',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'd2798367-4e80-4378-9335-0d456656d667',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '9f369fee-5cad-4d67-9f84-ab826d019e4f',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.status,
      position: 2,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'd5fb170e-da57-4973-aacb-edb864d7db44',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.error,
      position: 3,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '732e7334-18b6-4b99-9e6b-ad3c6bf0b7c9',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.updatedAt.universalIdentifier,
      position: 4,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '968222f7-662f-4e21-80c9-16b0d2b52378',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.status,
      operand: 'IS',
      value: ['FAILED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '89dc42dc-faef-42c7-9788-a5b359d55d87',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.updatedAt.universalIdentifier,
      direction: 'DESC',
    },
  ],
});
