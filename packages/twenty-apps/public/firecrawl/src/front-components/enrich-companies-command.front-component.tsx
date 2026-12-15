import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { runCompanyCommand } from 'src/front-components/utils/run-company-command.util';

const EnrichCompaniesCommand = () => {
  const companyIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();

  return (
    <Command
      execute={() =>
        runCompanyCommand('enqueue-enrich', { companyIds, selectionFilter }, {})
      }
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.enrichCompaniesFrontComponent,
  name: 'enrich-companies-command',
  description: 'Queues Firecrawl enrichment for the selected companies.',
  component: EnrichCompaniesCommand,
  isHeadless: true,
});
