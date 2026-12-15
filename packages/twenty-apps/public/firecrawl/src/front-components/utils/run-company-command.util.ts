import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { executeFirecrawlAction } from 'src/front-components/utils/execute-firecrawl-action.util';

type ActionResult = {
  success: boolean;
  message?: string;
  error?: string;
};

export type CompanySelection = {
  companyIds: string[];
  selectionFilter: unknown;
};

export const runCompanyCommand = async (
  action: string,
  { companyIds, selectionFilter }: CompanySelection,
  params: Record<string, unknown> = {},
): Promise<void> => {
  try {
    const result = await executeFirecrawlAction<ActionResult>(action, {
      ...params,
      companyIds,
      ...(companyIds.length === 0 ? { selectionFilter } : {}),
    });

    await enqueueSnackbar({
      message:
        result.message ??
        result.error ??
        (result.success ? 'Done.' : 'Something went wrong.'),
      variant: result.success ? 'success' : 'error',
    });
  } catch (error) {
    await enqueueSnackbar({
      message: error instanceof Error ? error.message : 'Something went wrong.',
      variant: 'error',
    });
  }
};
