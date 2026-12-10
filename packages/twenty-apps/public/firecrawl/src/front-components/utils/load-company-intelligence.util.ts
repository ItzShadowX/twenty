import { RestApiClient } from 'twenty-client-sdk/rest';

import {
  type CompanyIntelligence,
  type TrackedPageItem,
  type WebScrapeItem,
  type WebSignalItem,
} from 'src/front-components/types/company-intelligence.type';

export type CompanyIntelligenceData = {
  company: CompanyIntelligence | null;
  trackedPages: TrackedPageItem[];
  signals: WebSignalItem[];
  scrapes: WebScrapeItem[];
};

const readData = (response: unknown): Record<string, unknown> => {
  if (typeof response !== 'object' || response === null) {
    return {};
  }

  const envelope = response as Record<string, unknown>;

  return typeof envelope.data === 'object' && envelope.data !== null
    ? (envelope.data as Record<string, unknown>)
    : envelope;
};

const readList = <TItem>(response: unknown, plural: string): TItem[] => {
  const list = readData(response)[plural];

  return Array.isArray(list) ? (list as TItem[]) : [];
};

const readCompany = (response: unknown): CompanyIntelligence | null => {
  const data = readData(response);
  const company = data.company ?? data;

  return typeof company === 'object' && company !== null && 'id' in company
    ? (company as CompanyIntelligence)
    : null;
};

export const loadCompanyIntelligence = async (
  companyId: string,
): Promise<CompanyIntelligenceData> => {
  const client = new RestApiClient();
  const byCompany = `companyId[eq]:"${companyId}"`;

  const [companyResponse, pagesResponse, signalsResponse, scrapesResponse] =
    await Promise.all([
      client.get<unknown>(`/rest/companies/${encodeURIComponent(companyId)}`),
      client.get<unknown>('/rest/firecrawlTrackedPages', {
        query: {
          filter: byCompany,
          order_by: 'createdAt[AscNullsLast]',
          limit: 50,
        },
      }),
      client.get<unknown>('/rest/firecrawlWebSignals', {
        query: {
          filter: byCompany,
          order_by: 'detectedAt[DescNullsLast]',
          limit: 20,
        },
      }),
      client.get<unknown>('/rest/webScrapes', {
        query: {
          filter: byCompany,
          order_by: 'createdAt[DescNullsLast]',
          limit: 10,
        },
      }),
    ]);

  return {
    company: readCompany(companyResponse),
    trackedPages: readList<TrackedPageItem>(
      pagesResponse,
      'firecrawlTrackedPages',
    ),
    signals: readList<WebSignalItem>(signalsResponse, 'firecrawlWebSignals'),
    scrapes: readList<WebScrapeItem>(scrapesResponse, 'webScrapes'),
  };
};
