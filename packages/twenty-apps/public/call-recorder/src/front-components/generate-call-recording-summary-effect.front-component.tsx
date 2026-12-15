import { useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  CommandModal,
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { GENERATE_CALL_RECORDING_SUMMARY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  countSelectedCalendarEvents,
  requestCallRecordingSummaryGeneration,
} from 'src/front-components/utils/request-call-recording-summary-generation.util';

const describeEvents = (count: number | null) =>
  count === null
    ? 'every event matching this view'
    : `all ${count} event${count === 1 ? '' : 's'} matching this view`;

const GenerateCallRecordingSummary = () => {
  const calendarEventIds = useSelectedRecordIds();
  const calendarEventFilter = useSelectedRecordsFilter();
  const isSelectAll =
    calendarEventIds.length === 0 && calendarEventFilter !== null;
  const [matchingCount, setMatchingCount] = useState<number | null | undefined>(
    undefined,
  );
  const execute = () =>
    requestCallRecordingSummaryGeneration({
      calendarEventIds,
      calendarEventFilter,
    });

  // The dialog reads its text once, so the count must be known before it opens.
  useEffect(() => {
    if (!isSelectAll || matchingCount !== undefined) {
      return;
    }

    void countSelectedCalendarEvents(calendarEventFilter).then(
      setMatchingCount,
    );
  }, [calendarEventFilter, isSelectAll, matchingCount]);

  if (!isSelectAll) {
    return <Command execute={execute} />;
  }

  if (matchingCount === undefined) {
    return null;
  }

  return (
    <CommandModal
      title="Generate call summaries?"
      subtitle={`This writes or rewrites the AI summary of the call recordings of ${describeEvents(matchingCount)}. Work is queued and runs in the background.`}
      confirmButtonText="Generate"
      confirmButtonAccent="blue"
      execute={execute}
    />
  );
};

export default defineFrontComponent({
  universalIdentifier:
    GENERATE_CALL_RECORDING_SUMMARY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'generate-call-recording-summary-effect',
  description:
    'Requests AI summary generation for the call recordings of the selected calendar events.',
  component: GenerateCallRecordingSummary,
  isHeadless: true,
});
