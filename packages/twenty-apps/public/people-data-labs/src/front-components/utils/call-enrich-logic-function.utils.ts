import { RestApiClient } from 'twenty-client-sdk/rest';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { buildEnrichmentSnackbarParams } from 'src/front-components/utils/build-enrichment-snackbar-params';
import { type BulkEnrichResult } from 'src/types/bulk-enrich-result';

export type EnrichSelection = {
  recordIds: string[];
  selectionFilter: unknown;
};

type SelectionResponse = { success: boolean; message?: string; count?: number };

const postEnrich = <TResponse>(
  path: string,
  { recordIds, selectionFilter }: EnrichSelection,
  options: { countOnly?: boolean } = {},
) =>
  new RestApiClient().post<TResponse>(`/s${path}`, {
    recordIds,
    ...(recordIds.length === 0 ? { selectionFilter } : {}),
    ...options,
  });

export const countSelectedRecords = async (
  path: string,
  selection: EnrichSelection,
): Promise<number | null> => {
  try {
    return (
      (await postEnrich<SelectionResponse>(path, selection, { countOnly: true }))
        .count ?? null
    );
  } catch {
    return null;
  }
};

export const execute = async ({
  path,
  selection,
}: {
  path: string;
  selection: EnrichSelection;
}) => {
  try {
    const result = await postEnrich<BulkEnrichResult | SelectionResponse>(
      path,
      selection,
    );

    await enqueueSnackbar(
      'results' in result
        ? buildEnrichmentSnackbarParams(result)
        : {
            message: result.message ?? 'Enrichment queued.',
            variant: 'success',
          },
    );
  } catch {
    await enqueueSnackbar({
      message: 'Records enrichment failed',
      variant: 'error',
    });
  }
};
