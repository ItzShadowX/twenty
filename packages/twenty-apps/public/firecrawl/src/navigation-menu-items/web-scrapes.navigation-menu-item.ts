import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import { VIEW_AND_NAV_IDS } from 'src/constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: VIEW_AND_NAV_IDS.webScrapesNavItem,
  name: 'Web Scrapes',
  icon: 'IconFlame',
  color: 'orange',
  position: 1,
  type: NavigationMenuItemType.VIEW,
  viewUniversalIdentifier: VIEW_AND_NAV_IDS.webScrapesView,
});
