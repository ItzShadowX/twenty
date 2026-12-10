import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FirecrawlAutomationSettings } from 'src/front-components/components/automation/firecrawl-automation-settings';

export default defineFrontComponent({
  universalIdentifier: UI_IDS.automationFrontComponent,
  name: 'firecrawl-automation',
  description:
    'Firecrawl automation settings: automatic enrichment, monitoring, extraction engine and webhooks.',
  component: FirecrawlAutomationSettings,
});
