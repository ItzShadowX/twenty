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
  universalIdentifier: VIEW_IDS.slowWebsites,
  name: 'Slow websites',
  objectUniversalIdentifier: COMPANY.universalIdentifier,
  icon: 'IconGauge',
  position: 20,
  fields: [
    {
      universalIdentifier: 'eea56e4e-6820-4420-9163-df978ff6cc10',
      fieldMetadataUniversalIdentifier: COMPANY.fields.name.universalIdentifier,
      position: 0,
      isVisible: true,
      size: 200,
    },
    {
      universalIdentifier: '21a4ccaa-4187-479b-802b-d93ba434d567',
      fieldMetadataUniversalIdentifier:
        COMPANY.fields.domainName.universalIdentifier,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '9b04ced1-3663-461a-938f-103279a23669',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.performanceScore,
      position: 2,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: '726f99f3-3ba8-42ae-8f3c-681fc80583a3',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.lcpSeconds,
      position: 3,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'b01094e4-293b-46f8-bdd8-50ea05f44310',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.seoScore,
      position: 4,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '02c16e83-508f-4015-ae4c-c8a9248b63b6',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.insights,
      position: 5,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '51cd3b81-cedc-47b9-bf68-e79c01566c52',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.auditedAt,
      position: 6,
      isVisible: true,
      size: 150,
    },
  ],
  filters: [
    {
      universalIdentifier: '5eb333d2-272d-4068-af4e-0683f03be1bc',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.performanceScore,
      operand: 'LESS_THAN_OR_EQUAL',
      value: '49',
    },
  ],
  sorts: [
    {
      universalIdentifier: '1e0099f2-ccea-4ad3-8a6e-2f4c3fb0981e',
      fieldMetadataUniversalIdentifier: COMPANY_FIELD_IDS.performanceScore,
      direction: 'ASC',
    },
  ],
});
