import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FirecrawlConnectionSettings } from 'src/front-components/components/firecrawl-connection-settings';

export default defineFrontComponent({
  universalIdentifier: UI_IDS.connectionFrontComponent,
  name: 'firecrawl-connection',
  description:
    'Firecrawl connection settings: Cloud or self-hosted API URL, API key and connection status.',
  component: FirecrawlConnectionSettings,
});
