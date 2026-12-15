import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  CommandModal,
  useSelectedObjectMetadata,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import {
  countSelectedRecords,
  requestRecordVerification,
} from 'src/front-components/utils/request-record-verification';

const describeRecords = (count: number | null) =>
  count === null
    ? 'every record matching this view'
    : `all ${count} record${count === 1 ? '' : 's'} matching this view`;

const VerifyEmailCommand = () => {
  const objectMetadata = useSelectedObjectMetadata();
  const recordIds = useSelectedRecordIds();
  const selectionFilter = useSelectedRecordsFilter();
  const isSelectAll = recordIds.length === 0 && selectionFilter !== null;
  const [matchingCount, setMatchingCount] = useState<number | null | undefined>(
    undefined,
  );
  const selection = {
    objectNameSingular: objectMetadata?.nameSingular,
    recordIds,
    selectionFilter,
  };

  // The dialog reads its text once, so the count must be known before it opens.
  useEffect(() => {
    if (!isSelectAll || matchingCount !== undefined) {
      return;
    }

    void countSelectedRecords({
      objectNameSingular: objectMetadata?.nameSingular,
      recordIds: [],
      selectionFilter,
    }).then(setMatchingCount);
  }, [
    isSelectAll,
    matchingCount,
    objectMetadata?.nameSingular,
    selectionFilter,
  ]);

  if (!isSelectAll) {
    return <Command execute={() => requestRecordVerification(selection)} />;
  }

  if (matchingCount === undefined) {
    return null;
  }

  return (
    <CommandModal
      title="Verify emails?"
      subtitle={`This checks the emails of ${describeRecords(matchingCount)}. Verifications are queued and run in the background.`}
      confirmButtonText="Verify"
      confirmButtonAccent="blue"
      execute={() => requestRecordVerification(selection)}
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.verifyCommandFrontComponent,
  name: 'reacher-verify-email-command',
  description: 'Queues an email verification for the selected records.',
  component: VerifyEmailCommand,
  isHeadless: true,
});
