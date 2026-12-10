import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';

import {
  UI_IDS,
  WEB_SCRAPE_OBJECT_ID,
} from 'src/constants/universal-identifiers';

// An app-defined record page replaces the object's default layout, so include
// both a Fields tab and a Content preview tab.
export default definePageLayout({
  universalIdentifier: UI_IDS.webScrapeRecordPageLayout,
  name: 'Web Scrape record page',
  type: 'RECORD_PAGE',
  objectUniversalIdentifier: WEB_SCRAPE_OBJECT_ID,
  tabs: [
    {
      universalIdentifier: UI_IDS.webScrapeFieldsTab,
      title: 'Fields',
      position: 0,
      icon: 'IconList',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: UI_IDS.webScrapeFieldsWidget,
          title: 'Web Scrape fields',
          type: 'FIELDS',
          configuration: {
            configurationType: 'FIELDS',
          },
        },
      ],
    },
    {
      universalIdentifier: UI_IDS.webScrapeContentTab,
      title: 'Captured Content',
      position: 50,
      icon: 'IconFileText',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: UI_IDS.webScrapeContentWidget,
          title: 'Captured Content Viewer',
          type: 'FRONT_COMPONENT',
          heightBehavior: 'TAB_VIEWPORT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier:
              UI_IDS.webScrapeViewerFrontComponent,
          },
        },
      ],
    },
  ],
});
