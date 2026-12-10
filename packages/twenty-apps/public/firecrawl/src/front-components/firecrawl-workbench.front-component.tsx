import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FirecrawlWorkbench } from 'src/front-components/components/firecrawl-workbench';

export default defineFrontComponent({
  universalIdentifier: UI_IDS.workbenchFrontComponent,
  name: 'firecrawl-workbench',
  description:
    'Interactive Firecrawl workbench in Workspace Settings for scraping, mapping, crawling, and searching.',
  component: FirecrawlWorkbench,
});
