import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { watchCompaniesCommand } from 'src/front-components/utils/watch-companies-command.util';

const WatchCompaniesCommand = () => {
  const companyIds = useSelectedRecordIds();

  return <Command execute={() => watchCompaniesCommand(companyIds, true)} />;
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.watchCompaniesFrontComponent,
  name: 'watch-companies-command',
  description:
    'Starts tracking pricing, careers and news pages for the selected companies.',
  component: WatchCompaniesCommand,
  isHeadless: true,
});
