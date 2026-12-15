import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { runCompanyCommand } from 'src/front-components/utils/run-company-command.util';

const UnwatchCompaniesCommand = () => {
  const companyIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();

  return (
    <Command
      execute={() =>
        runCompanyCommand(
          'watch-many',
          { companyIds, selectionFilter },
          { watch: false },
        )
      }
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.unwatchCompaniesFrontComponent,
  name: 'unwatch-companies-command',
  description: 'Pauses all tracked pages for the selected companies.',
  component: UnwatchCompaniesCommand,
  isHeadless: true,
});
