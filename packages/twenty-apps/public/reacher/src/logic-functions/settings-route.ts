import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import { type Response } from 'twenty-sdk/logic-function';

import {
  LOGIC_FUNCTION_IDS,
  ROUTE_PATHS,
} from 'src/constants/universal-identifiers';
import {
  handleSettingsRequest,
  type SettingsRequest,
} from 'src/logic-functions/handlers/settings-handlers';
import { getReacherConfig } from 'src/utils/get-reacher-config';
import { jsonResponse, toErrorMessage } from 'src/utils/json-response';

const handler = async (event: RoutePayload): Promise<Response> => {
  try {
    const result = await handleSettingsRequest({
      request: (event.body ?? {}) as SettingsRequest,
      config: getReacherConfig(),
    });

    return result.success
      ? jsonResponse(result.data)
      : jsonResponse({ message: result.message }, result.status);
  } catch (error) {
    return jsonResponse({ message: toErrorMessage(error) }, 500);
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.settingsRoute,
  name: 'reacher-settings-route',
  description:
    'Backs the Reacher settings page: connection check and turning verification on or off for custom objects.',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: ROUTE_PATHS.settings,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
