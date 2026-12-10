import { isBoolean, isObject } from '@sniptt/guards';
import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';

const EXECUTE_ROUTE = '/s/firecrawl/execute';

// The route answers failures with a 4xx/5xx status and a JSON body that
// carries the Firecrawl reason, so that body is the result, not an exception.
export const executeFirecrawlAction = async <
  TResult extends { success: boolean },
>(
  action: string,
  params: Record<string, unknown> = {},
): Promise<TResult> => {
  try {
    return await new RestApiClient().post<TResult>(EXECUTE_ROUTE, {
      action,
      params,
    });
  } catch (error) {
    if (
      error instanceof RestApiClientError &&
      isObject(error.body) &&
      isBoolean((error.body as { success?: unknown }).success)
    ) {
      return error.body as TResult;
    }

    throw error;
  }
};
