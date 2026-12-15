import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { CompanyCommand } from 'src/front-components/components/company-command';

const WatchCompaniesCommand = () => (
  <CompanyCommand
    action="watch-many"
    params={{ watch: true }}
    confirmTitle="Watch companies?"
    confirmButtonText="Watch"
  />
);

export default defineFrontComponent({
  universalIdentifier: UI_IDS.watchCompaniesFrontComponent,
  name: 'watch-companies-command',
  description:
    'Starts tracking pricing, careers and news pages for the selected companies.',
  component: WatchCompaniesCommand,
  isHeadless: true,
});
