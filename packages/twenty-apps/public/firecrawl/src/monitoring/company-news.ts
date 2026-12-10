import { isNumber, isString } from '@sniptt/guards';
import { kv } from 'twenty-sdk/logic-function';

import { recordSignal } from 'src/monitoring/record-signal';
import {
  type FirecrawlSearchItem,
  type ScanCompanyNewsInput,
  type WebSignalImportance,
  type WebSignalType,
} from 'src/types/firecrawl.types';
import { getCompanyById, listWebSignalsByCompany } from 'src/utils/crm-client';
import { firecrawlSearch } from 'src/utils/firecrawl-client';
import { truncateText } from 'src/utils/format-helpers';
import { getSiteHost } from 'src/utils/key-pages';
import { toErrorMessage } from 'src/utils/run-budget';
import { generateWithTimeout } from 'src/utils/generate-with-timeout';

const MAX_RESULTS = 10;
const MAX_SIGNALS_PER_SCAN = 5;
const DEDUPE_WINDOW_DAYS = 180;
const NEWS_SIGNAL_TYPES: WebSignalType[] = [
  'FUNDING',
  'PRODUCT_LAUNCH',
  'LEADERSHIP_CHANGE',
  'PARTNERSHIP',
  'ACQUISITION',
  'HIRING_CHANGE',
  'PRICING_CHANGE',
  'NEWS',
];

export const NEWS_SCAN_KEY_PREFIX = 'news-scan:';

export type ScanCompanyNewsResult = {
  success: boolean;
  status: number;
  message: string;
  error?: string;
  companyId?: string;
  query?: string;
  resultsFound?: number;
  signalsCreated?: number;
  signals?: {
    title: string;
    url: string;
    signalType: string;
    importance: string;
  }[];
};

type NewsVerdict = {
  index: number;
  relevant: boolean;
  signalType: WebSignalType;
  importance: WebSignalImportance;
  title: string;
  summary: string;
};

const normalizeUrl = (url: string) =>
  url
    .replace(/[#?].*$/, '')
    .replace(/\/+$/, '')
    .toLowerCase();

const lookbackToTbs = (days: number): string =>
  days <= 1 ? 'qdr:d' : days <= 7 ? 'qdr:w' : days <= 31 ? 'qdr:m' : 'qdr:y';

const parseVerdicts = (raw: unknown, count: number): NewsVerdict[] => {
  if (!isString(raw)) {
    return [];
  }

  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');

  try {
    const parsed: unknown =
      start >= 0 && end > start ? JSON.parse(raw.slice(start, end + 1)) : [];

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object'),
      )
      .map((item) => ({
        index: isNumber(item.index) ? item.index : -1,
        relevant: item.relevant === true,
        signalType:
          NEWS_SIGNAL_TYPES.find((type) => type === item.signalType) ?? 'NEWS',
        importance:
          (['HIGH', 'MEDIUM', 'LOW'] as const).find(
            (value) => value === item.importance,
          ) ?? 'LOW',
        title: isString(item.title) ? item.title.trim() : '',
        summary: isString(item.summary) ? item.summary.trim() : '',
      }))
      .filter((verdict) => verdict.index >= 0 && verdict.index < count);
  } catch {
    return [];
  }
};

const classifyNews = async (
  companyName: string,
  domain: string,
  results: FirecrawlSearchItem[],
): Promise<NewsVerdict[] | null> => {
  const listing = results
    .map(
      (result, index) =>
        `[${index}] ${result.title ?? ''}\n${result.url}\n${(result.description ?? result.snippet ?? '').slice(0, 400)}`,
    )
    .join('\n\n');

  try {
    const response = await generateWithTimeout({
      input: `Company: ${companyName} (${domain})\n\nSearch results:\n${listing}`,
      instructions:
        'Decide which search results are real news about this specific company (not a different company with a similar name, not generic articles, not job boards or directories). For relevant ones, classify the news and write a plain headline and a one-sentence summary.',
      responseFormat: {
        type: 'json',
        schema: {
          type: 'object',
          properties: {
            verdictsJson: {
              type: 'string',
              description: `JSON array with one object per result: {"index": number, "relevant": boolean, "signalType": one of ${NEWS_SIGNAL_TYPES.join(', ')}, "importance": "HIGH" | "MEDIUM" | "LOW", "title": string, "summary": string}.`,
            },
          },
          required: ['verdictsJson'],
          additionalProperties: false,
        },
      },
    });

    return response.success && response.object
      ? parseVerdicts(response.object.verdictsJson, results.length)
      : null;
  } catch {
    return null;
  }
};

// Without the AI model, only results naming the company in the title are kept.
const classifyNewsByRules = (
  companyName: string,
  results: FirecrawlSearchItem[],
): NewsVerdict[] =>
  results.map((result, index) => ({
    index,
    relevant: (result.title ?? '')
      .toLowerCase()
      .includes(companyName.toLowerCase()),
    signalType: 'NEWS' as const,
    importance: 'LOW' as const,
    title: result.title ?? result.url,
    summary: truncateText(result.description ?? result.snippet ?? '', 300),
  }));

export const scanCompanyNews = async (
  input: ScanCompanyNewsInput,
): Promise<ScanCompanyNewsResult> => {
  const company = await getCompanyById(input.companyId);

  if (!company?.name) {
    return {
      success: false,
      status: 404,
      message: 'Company not found or has no name.',
      error: 'Company not found.',
    };
  }

  const domain = company.domainName?.primaryLinkUrl
    ? (getSiteHost(company.domainName.primaryLinkUrl) ?? '')
    : '';
  const query = `"${company.name}"`;
  const response = await firecrawlSearch({
    query,
    limit: MAX_RESULTS,
    sources: ['news', 'web'],
    tbs: lookbackToTbs(input.lookbackDays ?? 7),
  });

  if (!response.success) {
    return {
      success: false,
      status: 502,
      message: response.error ?? 'News search failed.',
      error: response.error,
    };
  }

  const data = response.data;
  const items = Array.isArray(data)
    ? data
    : [...(data?.news ?? []), ...(data?.web ?? [])];
  const since = new Date(
    Date.now() - DEDUPE_WINDOW_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const knownUrls = new Set(
    (
      await listWebSignalsByCompany(company.id, { sinceIso: since }).catch(
        () => [],
      )
    )
      .map((signal) => (signal.sourceUrl ? normalizeUrl(signal.sourceUrl) : ''))
      .filter(Boolean),
  );
  const seen = new Set<string>();
  const freshResults = items.filter((item) => {
    if (!isString(item.url)) {
      return false;
    }

    const key = normalizeUrl(item.url);

    if (knownUrls.has(key) || seen.has(key)) {
      return false;
    }

    seen.add(key);

    return true;
  });

  await kv
    .set(`${NEWS_SCAN_KEY_PREFIX}${company.id}`, new Date().toISOString())
    .catch(() => undefined);

  if (freshResults.length === 0) {
    return {
      success: true,
      status: 200,
      message: `No new news about ${company.name}.`,
      companyId: company.id,
      query,
      resultsFound: items.length,
      signalsCreated: 0,
      signals: [],
    };
  }

  const verdicts =
    (await classifyNews(company.name, domain, freshResults)) ??
    classifyNewsByRules(company.name, freshResults);
  const relevant = verdicts
    .filter((verdict) => verdict.relevant)
    .slice(0, MAX_SIGNALS_PER_SCAN);
  const signals: NonNullable<ScanCompanyNewsResult['signals']> = [];

  for (const verdict of relevant) {
    const result = freshResults[verdict.index];

    await recordSignal({
      companyId: company.id,
      title: truncateText(verdict.title || result.title || result.url, 200),
      signalType: verdict.signalType,
      importance: verdict.importance,
      summary: verdict.summary || truncateText(result.description ?? '', 600),
      details: `${result.title ?? ''}\n${result.url}\n\n${result.description ?? result.snippet ?? ''}`,
      sourceUrl: result.url,
    });

    signals.push({
      title: verdict.title || result.title || result.url,
      url: result.url,
      signalType: verdict.signalType,
      importance: verdict.importance,
    });
  }

  return {
    success: true,
    status: 200,
    message: `Found ${signals.length} news item(s) about ${company.name}.`,
    companyId: company.id,
    query,
    resultsFound: items.length,
    signalsCreated: signals.length,
    signals,
  };
};

export const handleScanCompanyNews = async (
  input: ScanCompanyNewsInput,
): Promise<ScanCompanyNewsResult> => {
  try {
    return await scanCompanyNews(input);
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `News scan failed: ${message}`,
      error: message,
    };
  }
};
