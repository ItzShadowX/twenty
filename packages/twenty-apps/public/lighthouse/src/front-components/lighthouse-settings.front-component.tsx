import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { LighthouseSettings } from 'src/front-components/components/lighthouse-settings';

export default defineFrontComponent({
  universalIdentifier: UI_IDS.settingsFrontComponent,
  name: 'lighthouse-settings',
  description: 'Lighthouse connection, API key and audit automation.',
  component: LighthouseSettings,
});
