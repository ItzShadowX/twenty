import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { CompanyCommand } from 'src/front-components/components/company-command';

const UnwatchCompaniesCommand = () => (
  <CompanyCommand
    action="watch-many"
    params={{ watch: false }}
    confirmTitle="Stop watching companies?"
    confirmButtonText="Stop watching"
  />
);

export default defineFrontComponent({
  universalIdentifier: UI_IDS.unwatchCompaniesFrontComponent,
  name: 'unwatch-companies-command',
  description: 'Pauses all tracked pages for the selected companies.',
  component: UnwatchCompaniesCommand,
  isHeadless: true,
});
