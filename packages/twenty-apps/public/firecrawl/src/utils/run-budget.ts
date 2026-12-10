import { MAX_REQUEST_TIMEOUT_MS } from 'src/utils/firecrawl-client';

// Remaining time for one run, so results can still be saved before the function times out.
export const createRunBudget = (totalMs: number = MAX_REQUEST_TIMEOUT_MS) => {
  const endsAt = Date.now() + totalMs;

  return (capMs: number = MAX_REQUEST_TIMEOUT_MS) =>
    Math.min(Math.max(endsAt - Date.now(), 0), capMs);
};

export type RunBudget = ReturnType<typeof createRunBudget>;

export const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));
