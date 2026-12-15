import { defineLogicFunction } from 'twenty-sdk/define';

import { REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { generateCallRecordingSummary } from 'src/logic-functions/flows/generate-call-recording-summary.util';
import { buildRetryableStepFailure } from 'src/logic-functions/utils/build-step-failure.util';
import { createCoreApiClientRunningAsApplication } from 'src/logic-functions/utils/create-core-api-client-running-as-application.util';

export const regenerateCallRecordingSummaryHandler = async ({
  callRecordingId,
}: {
  callRecordingId: string;
}): Promise<object> => {
  try {
    const result = await generateCallRecordingSummary(
      createCoreApiClientRunningAsApplication(),
      { callRecordingId, shouldRegenerateExistingSummary: true },
    );

    return { callRecordingId, ...result };
  } catch (error) {
    throw buildRetryableStepFailure('call recording summary generation', error);
  }
};

export default defineLogicFunction({
  universalIdentifier:
    REGENERATE_CALL_RECORDING_SUMMARY_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER,
  name: 'regenerate-call-recording-summary',
  description:
    'Queued worker that generates or regenerates the AI summary of one call recording.',
  timeoutSeconds: 60 * 4,
  handler: regenerateCallRecordingSummaryHandler,
});
