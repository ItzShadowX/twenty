import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { runCompanyCommand } from 'src/front-components/utils/run-company-command.util';

const MAX_WATCH_SELECTION = 50;

export const watchCompaniesCommand = async (
  companyIds: string[],
  watch: boolean,
): Promise<void> => {
  if (companyIds.length > MAX_WATCH_SELECTION) {
    await enqueueSnackbar({
      message: `Select at most ${MAX_WATCH_SELECTION} companies at once.`,
      variant: 'error',
    });

    return;
  }

  await runCompanyCommand('watch-many', { companyIds, watch });
};
