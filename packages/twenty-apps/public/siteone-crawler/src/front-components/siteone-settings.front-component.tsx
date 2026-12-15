import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { SiteOneSettings } from 'src/front-components/components/siteone-settings';

export default defineFrontComponent({
  universalIdentifier: UI_IDS.settingsFrontComponent,
  name: 'siteone-settings',
  description: 'SiteOne crawler service connection and crawl automation.',
  component: SiteOneSettings,
});
