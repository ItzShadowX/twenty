import {
  type EnrichSelectionResult,
  startSelectionEnrichment,
} from 'src/logic-functions/handlers/enrich-selection';
import { isRoutePayload } from 'src/logic-functions/utils/is-route-payload';
import {
  type EnrichableObject,
  readSelectionFilter,
} from 'src/logic-functions/utils/selection-filter';
import {
  type EnrichInput,
  toBulkEnrichInput,
} from 'src/logic-functions/utils/to-bulk-enrich-input';
import { type BulkEnrichInput } from 'src/types/bulk-enrich-input';
import { type BulkEnrichResult } from 'src/types/bulk-enrich-result';

export const runBulkEnrich = ({
  input,
  objectName,
  enrichCore,
}: {
  input: EnrichInput;
  objectName: EnrichableObject;
  enrichCore: (params: { input: BulkEnrichInput }) => Promise<BulkEnrichResult>;
}): Promise<BulkEnrichResult | EnrichSelectionResult> => {
  if (isRoutePayload(input)) {
    const recordIds = input.body?.recordIds ?? [];
    const filter = readSelectionFilter(input.body?.selectionFilter);
    const countOnly = input.body?.countOnly === true;

    if (recordIds.length === 0 && filter !== null) {
      return startSelectionEnrichment({ objectName, filter, countOnly });
    }

    if (countOnly) {
      return Promise.resolve({ success: true, count: recordIds.length });
    }
  }

  return enrichCore({ input: toBulkEnrichInput(input) });
};
