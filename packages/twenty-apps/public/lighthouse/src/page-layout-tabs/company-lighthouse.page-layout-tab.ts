import {
  definePageLayoutTab,
  PageLayoutTabLayoutMode,
  STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default definePageLayoutTab({
  universalIdentifier: UI_IDS.companyTab,
  pageLayoutUniversalIdentifier:
    STANDARD_PAGE_LAYOUT_UNIVERSAL_IDENTIFIERS.companyRecordPage
      .universalIdentifier,
  title: 'Lighthouse',
  position: 910,
  icon: 'IconGauge',
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: UI_IDS.companyTabWidget,
      title: 'Lighthouse',
      type: 'FRONT_COMPONENT',
      heightBehavior: 'TAB_VIEWPORT',
      configuration: {
        configurationType: 'FRONT_COMPONENT',
        frontComponentUniversalIdentifier: UI_IDS.companyTabFrontComponent,
      },
    },
  ],
});
