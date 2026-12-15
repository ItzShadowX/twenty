import { defineFrontComponent } from 'twenty-sdk/define';
import {
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { TEAMS_GENERATE_CALENDAR_EVENT_CALL_SUMMARY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { TeamsCallSummaryCommand } from 'src/features/transcripts/front-components/components/TeamsCallSummaryCommand';

const GenerateCalendarEventCallSummary = () => {
  const calendarEventIds = useSelectedRecordIds();
  const selectedRecordsFilter = useSelectedRecordsFilter();
  const isSelectAll =
    calendarEventIds.length === 0 && selectedRecordsFilter !== null;

  return (
    <TeamsCallSummaryCommand
      idsRequest={{ calendarEventIds }}
      filterRequest={
        isSelectAll ? { calendarEventFilter: selectedRecordsFilter } : null
      }
    />
  );
};

export default defineFrontComponent({
  universalIdentifier:
    TEAMS_GENERATE_CALENDAR_EVENT_CALL_SUMMARY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'generate-calendar-event-call-summary',
  description:
    'Writes or rewrites the AI summary of the Microsoft Teams Call Recordings of the selected calendar events.',
  component: GenerateCalendarEventCallSummary,
  isHeadless: true,
});
