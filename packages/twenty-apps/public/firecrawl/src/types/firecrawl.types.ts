export type FirecrawlOperation =
  | 'SCRAPE'
  | 'CRAWL'
  | 'MAP'
  | 'SEARCH'
  | 'ENRICH';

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
  metadata?: FirecrawlMetadata;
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
};
