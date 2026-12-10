import { defineView } from 'twenty-sdk/define';

import {
  RELATION_AND_STANDARD_FIELD_IDS,
  VIEW_AND_NAV_IDS,
  WEB_SCRAPE_FIELD_IDS,
  WEB_SCRAPE_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.webScrapesView,
  name: 'All Web Scrapes',
  objectUniversalIdentifier: WEB_SCRAPE_OBJECT_ID,
  icon: 'IconFlame',
  position: 0,
  fields: [
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldName,
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldOperation,
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.operation,
      position: 1,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldStatus,
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.status,
      position: 2,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldUrl,
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.url,
      position: 3,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldCompany,
      fieldMetadataUniversalIdentifier:
        RELATION_AND_STANDARD_FIELD_IDS.companyOnWebScrape,
      position: 4,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldPageCount,
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.pageCount,
      position: 5,
      isVisible: true,
      size: 100,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.viewFieldScrapedAt,
      fieldMetadataUniversalIdentifier: WEB_SCRAPE_FIELD_IDS.scrapedAt,
      position: 6,
      isVisible: true,
      size: 160,
    },
  ],
});
