import { defineFrontComponent } from 'twenty-sdk/define';

import { PDL_SETTINGS_UNIVERSAL_IDENTIFIERS } from 'src/constants/universal-identifiers';
import { PdlSettings } from 'src/front-components/components/pdl-settings';

export default defineFrontComponent({
  universalIdentifier: PDL_SETTINGS_UNIVERSAL_IDENTIFIERS.frontComponent,
  name: 'people-data-labs-settings',
  description: 'People Data Labs API keys and their failover order.',
  component: PdlSettings,
});
