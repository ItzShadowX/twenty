import { isNonEmptyString } from '@sniptt/guards';
import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';

import { ROUTE_PATHS } from 'src/constants/universal-identifiers';

export type SettingsAction =
  | 'health'
  | 'list-objects'
  | 'enable-object'
  | 'disable-object'
  | 'remove-fields';

export const callSettingsRoute = async <TResult>(
  action: SettingsAction,
  params: Record<string, unknown> = {},
): Promise<TResult> => {
  try {
    return await new RestApiClient().post<TResult>(`/s${ROUTE_PATHS.settings}`, {
      action,
      ...params,
    });
  } catch (error) {
    const body =
      error instanceof RestApiClientError
        ? (error.body as { message?: unknown } | undefined)
        : undefined;

    throw new Error(
      isNonEmptyString(body?.message)
        ? body.message
        : error instanceof Error
          ? error.message
          : 'The request failed.',
    );
  }
};
