import {
  type DatabaseEventPayload,
  defineLogicFunction,
  type ObjectRecordCreateEvent,
} from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { queueCompanyAudits } from 'src/jobs/audit-jobs';
import { type CompanyRecord } from 'src/utils/crm-client';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';
import { toWebsiteUrl } from 'src/utils/website-url';

type CompanyCreatedEvent = DatabaseEventPayload<
  ObjectRecordCreateEvent<CompanyRecord>
>;

const handler = async (event: CompanyCreatedEvent) => {
  if (!getLighthouseConfig().autoAudit) {
    return { skipped: true, reason: 'Automatic audits are off.' };
  }

  const company = event.properties.after;

  if (!toWebsiteUrl(company?.domainName?.primaryLinkUrl)) {
    return { skipped: true, reason: 'The company has no website.' };
  }

  const companyId = company.id ?? event.recordId;

  await queueCompanyAudits([companyId]);

  return { queued: true, companyId };
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.auditOnCompanyCreated,
  name: 'lighthouse_audit_on_company_created',
  description:
    'Queues a Lighthouse audit when a company with a website is created.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: {
    eventName: 'company.created',
  },
  handler,
});
