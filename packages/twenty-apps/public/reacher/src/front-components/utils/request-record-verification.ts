import { isNonEmptyString } from '@sniptt/guards';
import { RestApiClient, RestApiClientError } from 'twenty-client-sdk/rest';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { ROUTE_PATHS } from 'src/constants/universal-identifiers';

type VerifyRecordsResponse = {
  success: boolean;
  message?: string;
  count?: number;
};

type RecordSelection = {
  objectNameSingular?: string;
  recordIds: string[];
  selectionFilter: unknown;
};

const readErrorMessage = (error: unknown): string | undefined => {
  if (error instanceof RestApiClientError) {
    const body = error.body as { message?: unknown } | undefined;

    return isNonEmptyString(body?.message) ? body.message : undefined;
  }

  return undefined;
};

const postVerifyRecords = (
  { objectNameSingular, recordIds, selectionFilter }: RecordSelection,
  options: { countOnly?: boolean } = {},
) =>
  new RestApiClient().post<VerifyRecordsResponse>(
    `/s${ROUTE_PATHS.verifyRecords}`,
    {
      objectNameSingular,
      recordIds,
      ...(recordIds.length === 0 ? { selectionFilter } : {}),
      force: true,
      ...options,
    },
  );

export const countSelectedRecords = async (
  selection: RecordSelection,
): Promise<number | null> => {
  try {
    return (
      (await postVerifyRecords(selection, { countOnly: true })).count ?? null
    );
  } catch {
    return null;
  }
};

export const requestRecordVerification = async (
  selection: RecordSelection,
): Promise<void> => {
  try {
    const result = await postVerifyRecords(selection);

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
