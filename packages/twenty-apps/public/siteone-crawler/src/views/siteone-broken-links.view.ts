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
  universalIdentifier: VIEW_IDS.brokenLinks,
  name: 'Broken links',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconUnlink',
  position: 23,
  fields: [
    {
      universalIdentifier: 'a960a473-ffd9-45e7-add2-047eb74ef1fb',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: 'd21ea799-7950-4a9f-9b43-4d43139aac39',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'f76be417-8b1d-4836-a480-765b11234542',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.brokenLinks,
      position: 2,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '0bef468d-cf18-46b9-a013-14a397310fbc',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.pagesCrawled,
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '40ede128-88d2-4160-8498-9261e806a7be',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.insights,
      position: 4,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '0744d290-e925-4a81-8e76-682d1645fbeb',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.crawledAt,
      position: 5,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: '1b1e2d56-2d76-48b2-ae74-5dacbb50dfbd',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.brokenLinks,
      operand: 'GREATER_THAN_OR_EQUAL',
      value: '1',
    },
  ],
  sorts: [
    {
      universalIdentifier: 'bbcf8a75-9027-420d-8f0b-ac8ecbf0f391',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.brokenLinks,
      direction: 'DESC',
    },
  ],
});
