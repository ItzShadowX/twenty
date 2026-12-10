import {
  ApplicationHealthStatus,
  defineHealthCheck,
} from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { checkFirecrawlHealth } from 'src/utils/firecrawl-client';

export default defineHealthCheck({
  universalIdentifier: LOGIC_FUNCTION_IDS.healthCheck,
  name: 'firecrawl_health_check',
  description: 'Verifies connectivity to the self-hosted Firecrawl v2 API.',
  timeoutSeconds: 15,
  handler: async () => {
    const result = await checkFirecrawlHealth();

    if (result.success) {
      return { status: ApplicationHealthStatus.OK };
    }

    return {
      status: ApplicationHealthStatus.ERROR,
      title: 'Firecrawl instance unreachable',
      description:
        result.error ??
        `Could not reach Firecrawl at ${result.baseUrl}. Check that the firecrawl-api container is running and FIRECRAWL_BASE_URL is configured.`,
    };
  },
});
