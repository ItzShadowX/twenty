import { isObject } from '@sniptt/guards';
import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  type CompanyLighthouse,
  type LighthouseAuditItem,
} from 'src/front-components/types/company-lighthouse.type';

const HISTORY_LIMIT = 10;

const readData = (response: unknown): Record<string, unknown> => {
  if (!isObject(response)) {
    return {};
  }

  const envelope = response as Record<string, unknown>;

  return isObject(envelope.data)
    ? (envelope.data as Record<string, unknown>)
    : envelope;
};

export const loadCompanyLighthouse = async (
  companyId: string,
): Promise<{
  company: CompanyLighthouse | null;
  audits: LighthouseAuditItem[];
}> => {
  const client = new RestApiClient();
  const [companyResponse, auditsResponse] = await Promise.all([
    client.get<unknown>(`/rest/companies/${encodeURIComponent(companyId)}`),
    client.get<unknown>('/rest/lighthouseAudits', {
      query: {
        filter: `companyId[eq]:"${companyId}"`,
        order_by: 'auditedAt[DescNullsLast]',
        limit: HISTORY_LIMIT,
      },
    }),
  ]);
  const companyData = readData(companyResponse);
  const company = companyData.company ?? companyData;
  const audits = readData(auditsResponse).lighthouseAudits;

  return {
    company:
      isObject(company) && 'id' in (company as object)
        ? (company as CompanyLighthouse)
        : null,
    audits: Array.isArray(audits) ? (audits as LighthouseAuditItem[]) : [],
  };
};
