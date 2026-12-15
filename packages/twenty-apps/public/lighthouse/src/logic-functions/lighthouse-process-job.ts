import { defineLogicFunction } from 'twenty-sdk/define';

import { auditCompany } from 'src/audit/audit-company';
import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { type AuditJobPayload, processAuditPage } from 'src/jobs/audit-jobs';

const handler = async (payload: AuditJobPayload) => {
  switch (payload.action) {
    case 'audit': {
      const result = await auditCompany({ companyId: payload.companyId });

      return {
        outcome: result.success ? 'audited' : 'audit-failed',
        message: result.message,
      };
    }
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
