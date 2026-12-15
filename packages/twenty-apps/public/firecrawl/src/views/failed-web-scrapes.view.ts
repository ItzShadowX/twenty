import { defineView } from 'twenty-sdk/define';

import {
  RELATION_AND_STANDARD_FIELD_IDS,
  VIEW_AND_NAV_IDS,
  WEB_SCRAPE_FIELD_IDS,
  WEB_SCRAPE_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.webScrapesView,
  name: 'Failed runs',
  objectUniversalIdentifier: WEB_SCRAPE_OBJECT_ID,
  icon: 'IconAlertTriangle',
  position: 1,
  fields: [
    {
      universalIdentifier: '927d2d1e-bbf8-49cd-a08e-64fe681ff3ec',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: '800cb545-f517-40fc-8c34-8a116a2dc1a9',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.operation,
      position: 1,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '0e309283-a0fc-4068-bc48-23799a1f2511',
      fieldMetadataUniversalIdentifier:
        RELATION_AND_STANDARD_FIELD_IDS.companyOnWebScrape,
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '5460670b-491b-43d3-bf36-27a106562d68',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.url,
      position: 3,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: '6423732f-f0ad-48b0-a394-d91888bd82ae',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.httpStatusCode,
      position: 4,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'd2c9c544-2eba-4218-8d1e-9337689f3137',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.errorMessage,
      position: 5,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '47b23e8a-44db-4eff-b1f5-07ac775f266d',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.scrapedAt,
      position: 6,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '48350e95-bf26-472f-825a-8670950a85ed',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.status,
      operand: 'IS',
      value: ['FAILED'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '5bc58243-8493-4a13-bced-a88d631a4d92',
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.scrapedAt,
      direction: 'DESC',
    },
  ],
});
