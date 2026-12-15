import { useEffect, useState } from 'react';
import {
  Command,
  CommandModal,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import {
  countSelectedRecords,
  execute,
} from 'src/front-components/utils/call-enrich-logic-function.utils';

type EnrichCommandProps = {
  path: string;
  recordsLabel: { singular: string; plural: string };
  confirmTitle: string;
};

export const EnrichCommand = ({
  path,
  recordsLabel,
  confirmTitle,
}: EnrichCommandProps) => {
  const recordIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();
  const isSelectAll = recordIds.length === 0 && selectionFilter !== null;
  const [matchingCount, setMatchingCount] = useState<
    number | null | undefined
  >(undefined);
  const selection = { recordIds, selectionFilter };

  // The dialog reads its text once, so the count must be known before it opens.
  useEffect(() => {
    if (!isSelectAll || matchingCount !== undefined) {
      return;
    }

    void countSelectedRecords(path, {
      recordIds: [],
      selectionFilter,
    }).then(setMatchingCount);
  }, [isSelectAll, matchingCount, path, selectionFilter]);

  if (!isSelectAll) {
    return <Command execute={() => execute({ path, selection })} />;
  }

  if (matchingCount === undefined) {
    return null;
  }

  const records =
    matchingCount === null
      ? `every ${recordsLabel.singular} matching this view`
      : `all ${matchingCount} ${matchingCount === 1 ? recordsLabel.singular : recordsLabel.plural} matching this view`;

  return (
    <CommandModal
      title={confirmTitle}
      subtitle={`This enriches ${records} with People Data Labs. Work is queued and runs in the background.`}
      confirmButtonText="Enrich"
      confirmButtonAccent="blue"
      execute={() => execute({ path, selection })}
    />
  );
};
