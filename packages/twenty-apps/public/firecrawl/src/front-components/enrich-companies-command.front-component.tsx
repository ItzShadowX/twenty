import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { CompanyCommand } from 'src/front-components/components/company-command';

const EnrichCompaniesCommand = () => (
  <CompanyCommand
    action="enqueue-enrich"
    confirmTitle="Enrich companies?"
    confirmButtonText="Enrich"
  />
);

export default defineFrontComponent({
  universalIdentifier: UI_IDS.enrichCompaniesFrontComponent,
  name: 'enrich-companies-command',
  description: 'Queues Firecrawl enrichment for the selected companies.',
  component: EnrichCompaniesCommand,
  isHeadless: true,
});
