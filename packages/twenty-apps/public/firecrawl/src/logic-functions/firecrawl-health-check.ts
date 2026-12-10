import {
  ApplicationHealthStatus,
  defineHealthCheck,
} from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { checkFirecrawlHealth } from 'src/utils/firecrawl-client';

export default defineHealthCheck({
  universalIdentifier: LOGIC_FUNCTION_IDS.healthCheck,
  name: 'firecrawl_health_check',
  description: 'Verifies the Firecrawl Cloud API key or self-hosted instance is reachable.',
  timeoutSeconds: 15,
  handler: async () => {
    const result = await checkFirecrawlHealth();

    if (result.success) {
      return { status: ApplicationHealthStatus.OK };
    }

    return {
      status: ApplicationHealthStatus.ERROR,
      title: result.isCloud
        ? 'Firecrawl Cloud not connected'
        : 'Firecrawl instance unreachable',
      description:
        result.error ?? `Could not reach Firecrawl at ${result.baseUrl}.`,
    };
  },
});
