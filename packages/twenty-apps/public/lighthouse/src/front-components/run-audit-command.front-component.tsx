import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  CommandModal,
  enqueueSnackbar,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';
import { isDefined } from 'twenty-sdk/utils';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { executeLighthouseAction } from 'src/front-components/utils/execute-lighthouse-action.util';

type QueueResult = { success: boolean; message?: string };

const describeCompanies = (count: number | null) =>
  count === null
    ? 'every company matching this view'
    : `all ${count} compan${count === 1 ? 'y' : 'ies'} matching this view`;

const RunAuditCommand = () => {
  const companyIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();
  const isSelectAll = companyIds.length === 0 && isDefined(selectionFilter);
  const [matchingCount, setMatchingCount] = useState<number | null | undefined>(
    undefined,
  );

  const execute = async () => {
    try {
      const result = await executeLighthouseAction<QueueResult>(
        'queue-audits',
        {
          companyIds,
          ...(isSelectAll ? { selectionFilter } : {}),
        },
      );

      await enqueueSnackbar({
        message:
          result.message ??
          (result.success ? 'Audits queued.' : 'Could not queue the audits.'),
        variant: result.success ? 'success' : 'error',
      });
    } catch (error) {
      await enqueueSnackbar({
        message:
          error instanceof Error
            ? error.message
            : 'Could not queue the audits.',
        variant: 'error',
      });
    }
  };

  // The dialog reads its text once, so the count must be known before it opens.
  useEffect(() => {
    if (!isSelectAll || matchingCount !== undefined) {
      return;
    }

    executeLighthouseAction<{ success: boolean; count?: number }>(
      'count-companies',
      { selectionFilter },
    )
      .then((result) => setMatchingCount(result.count ?? null))
      .catch(() => setMatchingCount(null));
  }, [isSelectAll, matchingCount, selectionFilter]);

  if (!isSelectAll) {
    return <Command execute={execute} />;
  }

  if (matchingCount === undefined) {
    return null;
  }

  return (
    <CommandModal
      title="Audit websites with Lighthouse?"
      subtitle={`This audits ${describeCompanies(matchingCount)}. Audits are queued and run in the background.`}
      confirmButtonText="Audit"
      confirmButtonAccent="blue"
      execute={execute}
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.runAuditFrontComponent,
  name: 'run-lighthouse-audit-command',
  description: 'Queues Lighthouse audits for the selected companies.',
  component: RunAuditCommand,
  isHeadless: true,
});
