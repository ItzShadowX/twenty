import { useEffect, useState } from 'react';
import { Command, CommandModal, t } from 'twenty-sdk/front-component';

import {
  countTeamsCallSummariesSelection,
  requestTeamsCallSummaries,
  type TeamsCallSummariesRequest,
} from 'src/features/transcripts/front-components/utils/request-teams-call-summaries';

type TeamsCallSummaryCommandProps = {
  idsRequest: TeamsCallSummariesRequest;
  filterRequest: TeamsCallSummariesRequest | null;
};

export const TeamsCallSummaryCommand = ({
  idsRequest,
  filterRequest,
}: TeamsCallSummaryCommandProps) => {
  const [matchingCount, setMatchingCount] = useState<number | null | undefined>(
    undefined,
  );

  // The dialog reads its text once, so the count must be known before it opens.
  useEffect(() => {
    if (filterRequest === null || matchingCount !== undefined) {
      return;
    }

    void countTeamsCallSummariesSelection(filterRequest).then(setMatchingCount);
  }, [filterRequest, matchingCount]);

  if (filterRequest === null) {
    return <Command execute={() => requestTeamsCallSummaries(idsRequest)} />;
  }

  if (matchingCount === undefined) {
    return null;
  }

  return (
    <CommandModal
      title={t('Generate call summaries?')}
      subtitle={
        matchingCount === null
          ? t(
              'This writes or rewrites the AI summary of every Microsoft Teams call matching this view. Work runs in the background.',
            )
          : t(
              'This writes or rewrites the AI summary of the Microsoft Teams calls of all {matchingCount} records matching this view. Work runs in the background.',
              { matchingCount },
            )
      }
      confirmButtonText={t('Generate')}
      confirmButtonAccent="blue"
      execute={() => requestTeamsCallSummaries(filterRequest)}
    />
  );
};
