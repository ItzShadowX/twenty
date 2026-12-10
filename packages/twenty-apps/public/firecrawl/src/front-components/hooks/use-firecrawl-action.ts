import { useState } from 'react';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { executeFirecrawlAction } from 'src/front-components/utils/execute-firecrawl-action.util';

type ActionResult = {
  success: boolean;
  message?: string;
  error?: string;
};

export const useFirecrawlAction = (onSuccess?: () => void | Promise<void>) => {
  const [runningAction, setRunningAction] = useState<string | null>(null);

  const runAction = async <TResult extends ActionResult>(
    action: string,
    params: Record<string, unknown>,
    { silent = false }: { silent?: boolean } = {},
  ): Promise<TResult | null> => {
    setRunningAction(action);

    try {
      const result = await executeFirecrawlAction<TResult>(action, params);

      if (!silent || !result.success) {
        await enqueueSnackbar({
          message:
            result.message ??
            result.error ??
            (result.success ? 'Done.' : 'Something went wrong.'),
          variant: result.success ? 'success' : 'error',
        });
      }

      if (result.success) {
        await onSuccess?.();
      }

      return result;
    } catch (error) {
      await enqueueSnackbar({
        message:
          error instanceof Error ? error.message : 'Something went wrong.',
        variant: 'error',
      });

      return null;
    } finally {
      setRunningAction(null);
    }
  };

  return { runningAction, isRunning: runningAction !== null, runAction };
};
