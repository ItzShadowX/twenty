import { defineLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  type AuditJobPayload,
  processAuditJob,
  processAuditPage,
} from 'src/jobs/audit-jobs';

const handler = async (payload: AuditJobPayload) => {
  switch (payload.action) {
    case 'audit':
      return processAuditJob(payload);
    case 'audit-page':
      return processAuditPage(payload);
    default:
      return { outcome: 'unknown-action' };
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.processJob,
  name: 'lighthouse_process_job',
  description:
    'Runs queued Lighthouse work: company audits and pages of a bulk selection.',
  timeoutSeconds: 300,
  handler,
});
