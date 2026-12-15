import { useEffect, useState } from 'react';
import {
  Command,
  CommandModal,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';
import { isDefined } from 'twenty-sdk/utils';

import { executeFirecrawlAction } from 'src/front-components/utils/execute-firecrawl-action.util';
import { runCompanyCommand } from 'src/front-components/utils/run-company-command.util';

type CompanyCommandProps = {
  action: string;
  params?: Record<string, unknown>;
  confirmTitle: string;
  confirmButtonText: string;
};

const describeCompanies = (count: number | null) =>
  count === null
    ? 'every company matching this view'
    : `all ${count} compan${count === 1 ? 'y' : 'ies'} matching this view`;

export const CompanyCommand = ({
  action,
  params = {},
  confirmTitle,
  confirmButtonText,
}: CompanyCommandProps) => {
  const companyIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();
  const isSelectAll = companyIds.length === 0 && isDefined(selectionFilter);
  const [matchingCount, setMatchingCount] = useState<number | null | undefined>(
    undefined,
  );

  const execute = () =>
    runCompanyCommand(action, { companyIds, selectionFilter }, params);

  // The dialog reads its text once, so the count must be known before it opens.
  useEffect(() => {
    if (!isSelectAll || matchingCount !== undefined) {
      return;
    }

    executeFirecrawlAction<{ success: boolean; count?: number }>(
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
      title={confirmTitle}
      subtitle={`This runs on ${describeCompanies(matchingCount)}. Work is queued and runs in the background.`}
      confirmButtonText={confirmButtonText}
      confirmButtonAccent="blue"
      execute={execute}
    />
  );
};
