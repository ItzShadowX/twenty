export type FirecrawlOperation =
  | 'SCRAPE'
  | 'CRAWL'
  | 'MAP'
  | 'SEARCH'
  | 'ENRICH'
  | 'PEOPLE'
  | 'PROSPECT';

export type FirecrawlJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export type FirecrawlRuntimeConfig = {
  baseUrl: string;
  apiKey?: string;
  onlyMainContent: boolean;
  defaultCrawlLimit: number;
  timeoutMs: number;
};

export type FirecrawlMetadata = {
  title?: string;
  description?: string;
  language?: string;
  sourceURL?: string;
  url?: string;
  statusCode?: number;
  ogTitle?: string;
  ogDescription?: string;
  [key: string]: unknown;
};

export type FirecrawlDocument = {
  markdown?: string;
  html?: string;
  rawHtml?: string;
  links?: string[];
  json?: unknown;
  metadata?: FirecrawlMetadata;
};

export type FirecrawlJsonFormat = {
  type: 'json';
  schema: Record<string, unknown>;
  prompt?: string;
};

export type FirecrawlWebhookConfig = {
  url: string;
  headers?: Record<string, string>;
  metadata?: Record<string, string>;
  events?: ('started' | 'page' | 'completed' | 'failed')[];
};

export type FirecrawlBatchScrapeStartResponse = {
  success: boolean;
  id?: string;
  url?: string;
  invalidURLs?: string[];
  error?: string;
};

export type FirecrawlScrapeApiResponse = {
  success: boolean;
  data?: FirecrawlDocument;
  error?: string;
};

export type FirecrawlMapLink =
  | string
  | {
      url: string;
      title?: string;
      description?: string;
    };

export type FirecrawlMapApiResponse = {
  success: boolean;
  links?: FirecrawlMapLink[];
  error?: string;
};

export type FirecrawlCrawlStartResponse = {
  success: boolean;
  id?: string;
  url?: string;
  error?: string;
};

export type FirecrawlCrawlStatusResponse = {
  success?: boolean;
  status: string;
  total?: number;
  completed?: number;
  creditsUsed?: number;
  expiresAt?: string;
  next?: string | null;
  data?: FirecrawlDocument[];
  error?: string;
};

export type FirecrawlSearchItem = {
  url: string;
  title?: string;
  description?: string;
  snippet?: string;
  date?: string;
  markdown?: string;
  metadata?: FirecrawlMetadata;
};

export type FirecrawlSearchApiResponse = {
  success: boolean;
  data?:
    | FirecrawlSearchItem[]
    | {
        web?: FirecrawlSearchItem[];
        news?: FirecrawlSearchItem[];
        images?: FirecrawlSearchItem[];
      };
  error?: string;
};

export type FirecrawlHealthResult = {
  success: boolean;
  baseUrl: string;
  isCloud: boolean;
  hasApiKey: boolean;
  latencyMs: number;
  remainingCredits?: number;
  error?: string;
};

export type ScrapeInput = {
  url: string;
  onlyMainContent?: boolean;
  includeLinks?: boolean;
  waitFor?: number;
  includeTags?: string[];
  excludeTags?: string[];
  saveToCrm?: boolean;
  companyId?: string;
  personId?: string;
};

export type MapInput = {
  url: string;
  search?: string;
  limit?: number;
  includeSubdomains?: boolean;
  saveToCrm?: boolean;
  companyId?: string;
};

export type CrawlInput = {
  url: string;
  limit?: number;
  maxDiscoveryDepth?: number;
  includePaths?: string[];
  excludePaths?: string[];
  onlyMainContent?: boolean;
  waitForCompletion?: boolean;
  saveToCrm?: boolean;
  companyId?: string;
};

export type CrawlStatusInput = {
  jobId: string;
  cancel?: boolean;
  webScrapeId?: string;
};

export type SearchInput = {
  query: string;
  limit?: number;
  scrapeContent?: boolean;
  saveToCrm?: boolean;
  companyId?: string;
  personId?: string;
};

export type EnrichCompanyInput = {
  companyId: string;
  includeSubpages?: boolean;
  maxPages?: number;
  discoverPeople?: boolean;
};

export type ExtractionEngine = 'auto' | 'firecrawl' | 'twenty';

export type FirecrawlAutomationSettings = {
  extractionEngine: ExtractionEngine;
  autoEnrichOnCreate: boolean;
  refreshIntervalDays: number;
  autoTrackPages: boolean;
  newsMonitoring: boolean;
  signalTasks: boolean;
  discoverPeople: boolean;
  webhookBaseUrl?: string;
};

export type KeyPageType =
  | 'HOMEPAGE'
  | 'PRICING'
  | 'CAREERS'
  | 'BLOG'
  | 'NEWS'
  | 'CHANGELOG'
  | 'PRODUCT'
  | 'TEAM'
  | 'ABOUT'
  | 'CONTACT'
  | 'OTHER';

export type KeyPage = {
  type: KeyPageType;
  url: string;
};

export type TrackedPageType = Exclude<KeyPageType, 'ABOUT' | 'CONTACT'>;

export type CheckFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export type WebSignalType =
  | 'PRICING_CHANGE'
  | 'HIRING_CHANGE'
  | 'PRODUCT_LAUNCH'
  | 'FUNDING'
  | 'LEADERSHIP_CHANGE'
  | 'PARTNERSHIP'
  | 'ACQUISITION'
  | 'NEWS'
  | 'CONTENT_CHANGE';

export type WebSignalImportance = 'HIGH' | 'MEDIUM' | 'LOW';

export type FindPeopleInput = {
  companyId: string;
  url?: string;
  maxPeople?: number;
};

export type FindCompaniesInput = {
  query?: string;
  similarToCompanyId?: string;
  limit?: number;
  createRecords?: boolean;
  domains?: string[];
};

export type WatchCompanyInput = {
  companyId: string;
  watch?: boolean;
  pageTypes?: TrackedPageType[];
  frequency?: CheckFrequency;
};

export type TrackPageInput = {
  companyId: string;
  url: string;
  pageType?: TrackedPageType;
  frequency?: CheckFrequency;
};

export type ScanCompanyNewsInput = {
  companyId: string;
  lookbackDays?: number;
};
