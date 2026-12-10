import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { type BackgroundJobPayload } from 'src/jobs/background-jobs';
import { processBackgroundJob } from 'src/jobs/process-background-job';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.processFirecrawlJob,
  name: 'firecrawl_process_job',
  description:
    'Runs queued Firecrawl work: company enrichment, page checks, news scans, and finishing crawls.',
  timeoutSeconds: 300,
  handler: (payload: BackgroundJobPayload, context) =>
    processBackgroundJob(payload, { workspaceId: context.workspaceId }),
});
