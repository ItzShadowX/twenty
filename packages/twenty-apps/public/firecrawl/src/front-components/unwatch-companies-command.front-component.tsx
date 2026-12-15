import { defineFrontComponent } from 'twenty-sdk/define';
import { Command, useSelectedRecordIds } from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { watchCompaniesCommand } from 'src/front-components/utils/watch-companies-command.util';

const UnwatchCompaniesCommand = () => {
  const companyIds = useSelectedRecordIds();

  return <Command execute={() => watchCompaniesCommand(companyIds, false)} />;
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.unwatchCompaniesFrontComponent,
  name: 'unwatch-companies-command',
  description: 'Pauses all tracked pages for the selected companies.',
  component: UnwatchCompaniesCommand,
  isHeadless: true,
});
