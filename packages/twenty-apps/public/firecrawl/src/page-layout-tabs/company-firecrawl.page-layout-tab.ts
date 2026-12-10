import {
  definePageLayoutTab,
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default definePageLayoutTab({
  universalIdentifier: UI_IDS.companyRecordPageTab,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS.companyRecordPage
      .universalIdentifier,
  title: 'Firecrawl',
  position: 900,
  icon: 'IconFlame',
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: UI_IDS.companyRecordPageTabWidget,
      title: 'Firecrawl Web Intelligence',
      type: 'FRONT_COMPONENT',
      heightBehavior: 'TAB_VIEWPORT',
      configuration: {
        configurationType: 'FRONT_COMPONENT',
        frontComponentUniversalIdentifier: UI_IDS.companyTabFrontComponent,
      },
    },
  ],
});
