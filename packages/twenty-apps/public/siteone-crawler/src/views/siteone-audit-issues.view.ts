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
  name: 'SiteOne crawl issues',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconAlertTriangle',
  position: 24,
  fields: [
    {
      universalIdentifier: 'aa475a60-fe80-4093-9fd7-68938fca5f9e',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '9e67f231-21be-40a8-9ee9-9a8ad739ac1c',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'cf90891e-2fcc-449b-90f8-a32c826edef7',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.status,
      position: 2,
      isVisible: true,
      size: 140,
    },
    {
      universalIdentifier: 'e465c519-0b29-495b-951e-a34353149b7d',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.error,
      position: 3,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: 'e6048998-d711-4f69-8538-422cc9015bcf',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.updatedAt.universalIdentifier,
      position: 4,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: 'b81c6e13-3a6f-490e-9404-2360f7a07a65',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.status,
      operand: 'IS',
      value: ['FAILED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: 'ee9e910c-ce66-40aa-8fdc-380505e3bb0e',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.updatedAt.universalIdentifier,
      direction: 'DESC',
    },
  ],
});
