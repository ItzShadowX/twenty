import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { runCompanyCommand } from 'src/front-components/utils/run-company-command.util';

const WatchCompaniesCommand = () => {
  const companyIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();

  return (
    <Command
      execute={() =>
        runCompanyCommand(
          'watch-many',
          { companyIds, selectionFilter },
          { watch: true },
        )
      }
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.watchCompaniesFrontComponent,
  name: 'watch-companies-command',
  description:
    'Starts tracking pricing, careers and news pages for the selected companies.',
  component: WatchCompaniesCommand,
  isHeadless: true,
});
