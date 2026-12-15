import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  type AuditJobPayload,
  processAuditPage,
  processPollJob,
  processStartJob,
} from 'src/jobs/audit-jobs';

const handler = async (payload: AuditJobPayload) => {
  switch (payload.action) {
    case 'start':
      return processStartJob(payload);
    case 'poll':
      return processPollJob(payload);
    case 'audit-page':
      return processAuditPage(payload);
    default:
      return { outcome: 'unknown-action' };
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.processJob,
  name: 'siteone_process_job',
  description:
    'Runs queued SiteOne work: starting crawls, checking on them and paging through bulk selections.',
  timeoutSeconds: 180,
  handler,
});
