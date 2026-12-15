import { defineFrontComponent } from 'twenty-sdk/define';
import {
  useSelectedRecordIds,
  useSelectedRecordsFilter,
} from 'twenty-sdk/front-component';

import { TEAMS_GENERATE_CALL_RECORDING_CALL_SUMMARY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER } from 'src/features/transcripts/constants/universal-identifiers';
import { TeamsCallSummaryCommand } from 'src/features/transcripts/front-components/components/TeamsCallSummaryCommand';

const GenerateCallRecordingCallSummary = () => {
  const callRecordingIds = useSelectedRecordIds();
  const selectedRecordsFilter = useSelectedRecordsFilter();
  const isSelectAll =
    callRecordingIds.length === 0 && selectedRecordsFilter !== null;

  return (
    <TeamsCallSummaryCommand
      idsRequest={{ callRecordingIds }}
      filterRequest={
        isSelectAll ? { callRecordingFilter: selectedRecordsFilter } : null
      }
    />
  );
};

export default defineFrontComponent({
  universalIdentifier:
    TEAMS_GENERATE_CALL_RECORDING_CALL_SUMMARY_FRONT_COMPONENT_UNIVERSAL_IDENTIFIER,
  name: 'generate-call-recording-call-summary',
  description:
    'Writes or rewrites the AI summary of the selected Microsoft Teams Call Recordings.',
  component: GenerateCallRecordingCallSummary,
  isHeadless: true,
});
