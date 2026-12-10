import { defineHealthCheck } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { checkConnection } from 'src/logic-functions/handlers/settings-handlers';
import { getReacherConfig } from 'src/utils/get-reacher-config';

export default defineHealthCheck({
  universalIdentifier: LOGIC_FUNCTION_IDS.healthCheck,
  name: 'reacher_health_check',
  description: 'Checks that the configured Reacher instance answers and accepts the secret.',
  timeoutSeconds: 15,
  handler: async () => {
    const health = await checkConnection(getReacherConfig());

    if (health.success) {
      return { status: 'OK' };
    }

    return {
      status: 'ERROR',
      title: 'Reacher is not reachable',
      description: health.error ?? `No answer from ${health.apiUrl}.`,
    };
  },
});
