import {
  type DatabaseEventPayload,
  defineLogicFunction,
  type ObjectRecordUpdateEvent,
} from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { queueCompanyAudits } from 'src/jobs/audit-jobs';
import { type CompanyRecord } from 'src/utils/crm-client';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';
import { toWebsiteUrl } from 'src/utils/website-url';

type CompanyUpdatedEvent = DatabaseEventPayload<
  ObjectRecordUpdateEvent<CompanyRecord>
>;

const handler = async (event: CompanyUpdatedEvent) => {
  if (!getLighthouseConfig().autoAudit) {
    return { skipped: true, reason: 'Automatic audits are off.' };
  }

  const previousUrl = toWebsiteUrl(
    event.properties.before?.domainName?.primaryLinkUrl,
  );
  const nextUrl = toWebsiteUrl(
    event.properties.after?.domainName?.primaryLinkUrl,
  );

  if (nextUrl === null || nextUrl === previousUrl) {
    return { skipped: true, reason: 'The website did not change.' };
  }

  const companyId = event.properties.after?.id ?? event.recordId;

  await queueCompanyAudits([companyId]);

  return { queued: true, companyId };
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.auditOnCompanyDomainUpdated,
  name: 'lighthouse_audit_on_company_domain_updated',
  description: 'Queues a Lighthouse audit when a company website changes.',
  timeoutSeconds: 30,
  databaseEventTriggerSettings: {
    eventName: 'company.updated',
    updatedFields: ['domainName'],
  },
  handler,
});
