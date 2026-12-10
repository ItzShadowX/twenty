import { isNonEmptyString } from '@sniptt/guards';
import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { ROUTE_PATHS } from 'src/constants/universal-identifiers';

type VerifyRecordsResponse = { success: boolean; message?: string };

const readErrorMessage = (error: unknown): string | undefined => {
  if (error instanceof RestApiClientError) {
    const body = error.body as { message?: unknown } | undefined;

    return isNonEmptyString(body?.message) ? body.message : undefined;
  }

  return undefined;
};

export const requestRecordVerification = async ({
  objectNameSingular,
  recordIds,
}: {
  objectNameSingular?: string;
  recordIds: string[];
}): Promise<void> => {
  try {
    const result = await new RestApiClient().post<VerifyRecordsResponse>(
      `/s${ROUTE_PATHS.verifyRecords}`,
      { objectNameSingular, recordIds, force: true },
    );

    await enqueueSnackbar({
      message: result.message ?? 'Email verification queued.',
      variant: 'success',
    });
  } catch (error) {
    await enqueueSnackbar({
      message:
        readErrorMessage(error) ?? 'Could not queue the email verification.',
      variant: 'error',
    });
  }
};
