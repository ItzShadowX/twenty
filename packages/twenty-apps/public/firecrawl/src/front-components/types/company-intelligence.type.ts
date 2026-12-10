export type CompanyIntelligence = {
  id: string;
  name?: string | null;
  domainName?: { primaryLinkUrl?: string | null } | null;
  firecrawlSummary?: string | null;
  firecrawlLastScrapedAt?: string | null;
  firecrawlIndustry?: string | null;
  firecrawlBusinessModel?: string | null;
  firecrawlPricingModel?: string | null;
  firecrawlStartingPrice?: string | null;
  firecrawlProducts?: string | null;
  firecrawlTargetCustomers?: string | null;
  firecrawlFoundedYear?: number | null;
  firecrawlEmployeeCount?: number | null;
  firecrawlHeadquarters?: string | null;
  firecrawlTechnologies?: string | null;
  firecrawlOpenRoles?: number | null;
  firecrawlContactEmails?: string | null;
  firecrawlContactPhone?: string | null;
  firecrawlEnrichmentStatus?: string | null;
  firecrawlEnrichmentError?: string | null;
  firecrawlProspectQuery?: string | null;
};

export type TrackedPageItem = {
  id: string;
  name?: string | null;
  url?: string | null;
  pageType?: string | null;
  isActive?: boolean | null;
  checkFrequency?: string | null;
  checkStatus?: string | null;
  lastCheckedAt?: string | null;
  lastChangedAt?: string | null;
  lastChangeSummary?: string | null;
  changeCount?: number | null;
  lastError?: string | null;
};

export type WebSignalItem = {
  id: string;
  name?: string | null;
  signalType?: string | null;
  importance?: string | null;
  summary?: string | null;
  sourceUrl?: string | null;
  detectedAt?: string | null;
};

export type WebScrapeItem = {
  id: string;
  name?: string | null;
  url?: string | null;
  operation?: string | null;
  status?: string | null;
  summary?: string | null;
  pageCount?: number | null;
  scrapedAt?: string | null;
};

export type CompanyCandidateItem = {
  name: string;
  domain: string;
  url: string;
  description?: string;
  existingCompanyId?: string;
};
