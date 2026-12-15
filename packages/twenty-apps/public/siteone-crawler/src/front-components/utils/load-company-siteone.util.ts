import { isObject } from '@sniptt/guards';
import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  type CompanySiteOne,
  type SiteOneAuditItem,
} from 'src/front-components/types/company-siteone.type';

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

export const loadCompanySiteOne = async (
  companyId: string,
): Promise<{ company: CompanySiteOne | null; audits: SiteOneAuditItem[] }> => {
  const client = new RestApiClient();
  const [companyResponse, auditsResponse] = await Promise.all([
    client.get<unknown>(`/rest/companies/${encodeURIComponent(companyId)}`),
    client.get<unknown>('/rest/siteoneAudits', {
      query: {
        filter: `companyId[eq]:"${companyId}"`,
        order_by: 'startedAt[DescNullsLast]',
        limit: HISTORY_LIMIT,
      },
    }),
  ]);
  const companyData = readData(companyResponse);
  const company = companyData.company ?? companyData;
  const audits = readData(auditsResponse).siteoneAudits;

  return {
    company:
      isObject(company) && 'id' in (company as object)
        ? (company as CompanySiteOne)
        : null,
    audits: Array.isArray(audits) ? (audits as SiteOneAuditItem[]) : [],
  };
};
