import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  handleVerifyRecordJob,
  handleVerifyRecordJobFailure,
} from 'src/logic-functions/handlers/verify-record-job-handlers';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.verifyRecordEmail,
  name: 'reacher-verify-record-email',
  description:
    'Queued worker that verifies the email of one record with Reacher and saves the result on it.',
  timeoutSeconds: 90,
  retryLimit: 3,
  handler: handleVerifyRecordJob,
  onJobFailure: handleVerifyRecordJobFailure,
});
