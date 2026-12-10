import {
  defineNavigationMenuItem,
  NavigationMenuItemType,
} from 'twenty-sdk/define';

import {
  VIEW_AND_NAV_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineNavigationMenuItem({
  universalIdentifier: VIEW_AND_NAV_IDS.webSignalsNavItem,
  position: 2,
  type: NavigationMenuItemType.OBJECT,
  targetObjectUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
});
