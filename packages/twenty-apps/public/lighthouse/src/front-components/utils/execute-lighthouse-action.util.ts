import { isBoolean, isObject } from '@sniptt/guards';
import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';

import { ROUTE_PATHS } from 'src/constants/universal-identifiers';

export type LighthouseAction = 'health' | 'count-companies' | 'queue-audits';

// The route answers failures with a 4xx/5xx status and a JSON body that explains them, so that body is the result.
export const executeLighthouseAction = async <
  TResult extends { success: boolean },
>(
  action: LighthouseAction,
  params: Record<string, unknown> = {},
): Promise<TResult> => {
  try {
    return await new RestApiClient().post<TResult>(`/s${ROUTE_PATHS.execute}`, {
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
