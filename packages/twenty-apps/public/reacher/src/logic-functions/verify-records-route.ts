import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import { type Response } from 'twenty-sdk/logic-function';

import {
  LOGIC_FUNCTION_IDS,
  ROUTE_PATHS,
} from 'src/constants/universal-identifiers';
import {
  verifyRecords,
  type VerifyRecordsInput,
} from 'src/logic-functions/handlers/verify-records-handler';
import { getReacherConfig } from 'src/utils/get-reacher-config';
import { jsonResponse, toErrorMessage } from 'src/utils/json-response';

const handler = async (event: RoutePayload): Promise<Response> => {
  try {
    const result = await verifyRecords({
      input: (event.body ?? {}) as VerifyRecordsInput,
      config: getReacherConfig(),
    });

    return jsonResponse(result, result.success ? 200 : result.status);
  } catch (error) {
    return jsonResponse(
      { success: false, message: toErrorMessage(error) },
      500,
    );
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.verifyRecordsRoute,
  name: 'reacher_verify_records_route',
  description:
    'Queues email verifications for the selected records. Used by the "Verify email" command.',
  timeoutSeconds: 60,
  handler,
  httpRouteTriggerSettings: {
    path: ROUTE_PATHS.verifyRecords,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
