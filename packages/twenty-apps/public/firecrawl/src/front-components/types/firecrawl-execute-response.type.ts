export type FirecrawlLink =
  | string
  | { url: string; title?: string; description?: string };

export type FirecrawlExecuteResponse = {
  success: boolean;
  message?: string;
  error?: string;
  title?: string;
  url?: string;
  summary?: string;
  markdown?: string;
  links?: FirecrawlLink[];
  count?: number;
  jobId?: string;
  crawlStatus?: string;
  pageCount?: number;
  pages?: Array<{ url: string; title: string; markdown: string }>;
  results?: Array<{
    title: string;
    url: string;
    description: string;
    markdown?: string;
  }>;
  webScrapeId?: string;
};

export type FirecrawlWorkbenchAction = 'scrape' | 'map' | 'crawl' | 'search';
