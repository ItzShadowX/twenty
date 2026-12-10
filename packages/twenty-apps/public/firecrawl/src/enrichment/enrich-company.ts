import { isNonEmptyString } from '@sniptt/guards';

import {
  buildCompanyPatch,
  buildProfileFacts,
  type CompanyProfileFacts,
  mergeProfilesByPage,
} from 'src/enrichment/company-profile-mapping';
import { discoverKeyPagesFromMap } from 'src/enrichment/discover-key-pages';
import { findPeopleForCompany } from 'src/enrichment/find-people';
import {
  type ExtractedRecord,
  getExtractedNumber,
} from 'src/extraction/extraction-schema';
import {
  CAREERS_SCHEMA,
  COMPANY_PROFILE_SCHEMA,
} from 'src/extraction/extraction-schemas';
import {
  extractFromText,
  type ResolvedExtractionEngine,
  scrapeWithExtraction,
} from 'src/extraction/structured-extraction';
import { watchCompany } from 'src/monitoring/watch-company';
import {
  type EnrichCompanyInput,
  type FirecrawlDocument,
  type KeyPage,
  type KeyPageType,
} from 'src/types/firecrawl.types';
import { getAutomationSettings } from 'src/utils/automation-settings';
import {
  getCompanyById,
  type TwentyCompanyRecord,
  updateCompany,
  upsertCompanyWebScrape,
} from 'src/utils/crm-client';
import { detectTechnologies } from 'src/utils/detect-technologies';
import { normalizeTargetUrl } from 'src/utils/firecrawl-client';
import {
  extractHostnameLabel,
  extractSocialLinksAndEmails,
  extractSummaryFromMarkdown,
  formatLinksForStorage,
  truncateText,
} from 'src/utils/format-helpers';
import { findKeyPages, isEmailOnSite } from 'src/utils/key-pages';
import { createRunBudget, toErrorMessage } from 'src/utils/run-budget';

// The function times out at 300s; scraping stops early so AI extraction and saving still fit.
const RUN_BUDGET_MS = 270_000;
const SCRAPE_BUDGET_MS = 170_000;
const AI_TIMEOUT_MS = 60_000;
const MIN_PEOPLE_BUDGET_MS = 40_000;
const WATCH_RESERVE_MS = 15_000;
const MIN_PAGE_BUDGET_MS = 8_000;
const MAP_TIMEOUT_MS = 15_000;
const DEFAULT_EXTRA_PAGES = 3;
const MAX_EXTRA_PAGES = 4;
const PROFILE_PAGE_PRIORITY: KeyPageType[] = [
  'ABOUT',
  'PRICING',
  'CONTACT',
  'PRODUCT',
];

type ScrapedPage = {
  type: KeyPageType;
  url: string;
  document: FirecrawlDocument;
  extracted: ExtractedRecord | null;
};

export type EnrichCompanyResult = {
  success: boolean;
  status: number;
  message: string;
  error?: string;
  companyId?: string;
  companyName?: string;
  url?: string;
  summary?: string;
  industry?: string;
  businessModel?: string;
  pricingModel?: string;
  startingPrice?: string;
  products?: string;
  targetCustomers?: string;
  foundedYear?: number;
  employeeCount?: number;
  headquarters?: string;
  technologies?: string[];
  openRoles?: number;
  linkedinUrl?: string;
  xUrl?: string;
  emails?: string[];
  keyPages?: KeyPage[];
  pagesScraped?: number;
  engine?: ResolvedExtractionEngine;
  extractionWarning?: string;
  peopleCreated?: number;
  trackedPages?: number;
  webScrapeId?: string;
};

const failure = (
  status: number,
  message: string,
  error: string = message,
): EnrichCompanyResult => ({ success: false, status, message, error });

const setEnrichmentStatus = async (
  companyId: string,
  status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED',
  error = '',
): Promise<void> => {
  await updateCompany(companyId, {
    firecrawlEnrichmentStatus: status,
    firecrawlEnrichmentError: truncateText(error, 500),
  }).catch(() => undefined);
};

export const markCompaniesQueued = async (companyIds: string[]) => {
  for (const companyId of companyIds) {
    await setEnrichmentStatus(companyId, 'QUEUED');
  }
};

const scrapeProfilePages = async ({
  homepageUrl,
  keyPages,
  maxExtraPages,
  engine,
  remainingMs,
}: {
  homepageUrl: string;
  keyPages: KeyPage[];
  maxExtraPages: number;
  engine: ResolvedExtractionEngine;
  remainingMs: ReturnType<typeof createRunBudget>;
}): Promise<ScrapedPage[]> => {
  const targets = PROFILE_PAGE_PRIORITY.map((type) =>
    keyPages.find((page) => page.type === type),
  )
    .filter(
      (page): page is KeyPage => Boolean(page) && page?.url !== homepageUrl,
    )
    .slice(0, maxExtraPages);
  const pages: ScrapedPage[] = [];

  for (const target of targets) {
    if (remainingMs() < MIN_PAGE_BUDGET_MS) {
      break;
    }

    const result = await scrapeWithExtraction({
      url: target.url,
      schema: COMPANY_PROFILE_SCHEMA,
      includeLinks: true,
      onlyMainContent: true,
      timeoutMs: remainingMs(),
      // With the workspace AI, one extraction over all pages is cheaper than one per page.
      skipTwentyExtraction: engine === 'twenty',
    });

    if (result.success && result.document.markdown) {
      pages.push({
        type: target.type,
        url: target.url,
        document: result.document,
        extracted: result.extracted,
      });
    }
  }

  return pages;
};

const countOpenRoles = async ({
  careersUrl,
  remainingMs,
  aiTimeoutMs,
}: {
  careersUrl: string;
  remainingMs: ReturnType<typeof createRunBudget>;
  aiTimeoutMs: number;
}): Promise<number | undefined> => {
  if (remainingMs() < MIN_PAGE_BUDGET_MS) {
    return undefined;
  }

  const result = await scrapeWithExtraction({
    url: careersUrl,
    schema: CAREERS_SCHEMA,
    includeLinks: false,
    onlyMainContent: true,
    timeoutMs: remainingMs(),
    aiTimeoutMs,
  });

  return result.success
    ? getExtractedNumber(result.extracted, 'openRoleCount')
    : undefined;
};

const buildCombinedMarkdown = (
  pages: { title: string; url: string; markdown: string }[],
) =>
  pages
    .map(
      (page) =>
        `## ${page.title}\nSource: ${page.url}\n\n${page.markdown.trim()}`,
    )
    .join('\n\n---\n\n');

export const enrichCompany = async (
  input: EnrichCompanyInput,
): Promise<EnrichCompanyResult> => {
  const companyId = input.companyId?.trim();

  if (!companyId) {
    return failure(400, 'companyId is required.');
  }

  let company: TwentyCompanyRecord | null;

  try {
    company = await getCompanyById(companyId);
  } catch (error) {
    return failure(
      500,
      `Could not load company ${companyId}.`,
      toErrorMessage(error),
    );
  }

  if (!company) {
    return failure(
      404,
      `Company ${companyId} was not found.`,
      'Company record not found.',
    );
  }

  const rawDomain = company.domainName?.primaryLinkUrl?.trim();

  if (!rawDomain) {
    const message = `Company "${company.name ?? companyId}" has no domain URL set.`;

    await setEnrichmentStatus(
      companyId,
      'FAILED',
      'Set a domain on the company first.',
    );

    return failure(
      400,
      message,
      'Set a Domain Name on the company before enriching with Firecrawl.',
    );
  }

  await setEnrichmentStatus(companyId, 'RUNNING');

  try {
    return await runEnrichment({ input, company, rawDomain });
  } catch (error) {
    const message = toErrorMessage(error);

    await setEnrichmentStatus(companyId, 'FAILED', message);

    return failure(500, `Company enrichment failed: ${message}`, message);
  }
};

const runEnrichment = async ({
  input,
  company,
  rawDomain,
}: {
  input: EnrichCompanyInput;
  company: TwentyCompanyRecord;
  rawDomain: string;
}): Promise<EnrichCompanyResult> => {
  const companyId = company.id;
  const settings = getAutomationSettings();
  const homepageUrl = normalizeTargetUrl(rawDomain);
  const runRemainingMs = createRunBudget(RUN_BUDGET_MS);
  const remainingMs = createRunBudget(SCRAPE_BUDGET_MS);

  // Navigation and footer links are where pricing, careers and contact pages live.
  const homepage = await scrapeWithExtraction({
    url: homepageUrl,
    schema: COMPANY_PROFILE_SCHEMA,
    includeLinks: true,
    includeRawHtml: true,
    onlyMainContent: false,
    timeoutMs: remainingMs(),
    skipTwentyExtraction: true,
  });

  if (!homepage.success) {
    await setEnrichmentStatus(companyId, 'FAILED', homepage.error);

    return failure(
      502,
      `Could not scrape ${homepageUrl}: ${homepage.error}`,
      homepage.error,
    );
  }

  const engine = homepage.engine;
  const homepageDocument = homepage.document;
  const homepageLinks = homepageDocument.links ?? [];
  let keyPages = findKeyPages(homepageLinks, homepageUrl);

  if (remainingMs() > MIN_PAGE_BUDGET_MS * 2) {
    keyPages = await discoverKeyPagesFromMap({
      siteUrl: homepageUrl,
      existing: keyPages,
      timeoutMs: remainingMs(MAP_TIMEOUT_MS),
    });
  }

  const maxExtraPages =
    input.includeSubpages === false
      ? 0
      : Math.min(
          Math.max(input.maxPages ?? DEFAULT_EXTRA_PAGES, 0),
          MAX_EXTRA_PAGES,
        );

  const subpages = await scrapeProfilePages({
    homepageUrl,
    keyPages,
    maxExtraPages,
    engine,
    remainingMs,
  });

  const homepageTitle =
    homepageDocument.metadata?.title ||
    company.name ||
    extractHostnameLabel(homepageUrl);
  const combinedMarkdown = buildCombinedMarkdown([
    {
      title: homepageTitle,
      url: homepageUrl,
      markdown: homepageDocument.markdown ?? '',
    },
    ...subpages.map((page) => ({
      title: page.document.metadata?.title || page.url,
      url: page.url,
      markdown: page.document.markdown ?? '',
    })),
  ]);

  let profile: ExtractedRecord;
  let extractionWarning = homepage.extractionError;

  if (engine === 'firecrawl') {
    profile = mergeProfilesByPage({
      HOMEPAGE: homepage.extracted,
      ...Object.fromEntries(
        subpages.map((page) => [page.type, page.extracted]),
      ),
    });
  } else {
    const { extracted, error } = await extractFromText({
      text: combinedMarkdown,
      schema: COMPANY_PROFILE_SCHEMA,
      context: `Company: ${company.name ?? ''}\nWebsite: ${homepageUrl}`,
      timeoutMs: runRemainingMs(AI_TIMEOUT_MS),
    });

    profile = extracted ?? {};
    extractionWarning = error;
  }

  const careersPage = keyPages.find((page) => page.type === 'CAREERS');
  const openRoles = careersPage
    ? await countOpenRoles({
        careersUrl: careersPage.url,
        remainingMs,
        aiTimeoutMs: runRemainingMs(AI_TIMEOUT_MS / 2),
      }).catch(() => undefined)
    : undefined;

  const allLinks = [
    ...homepageLinks,
    ...subpages.flatMap((page) => page.document.links ?? []),
  ];
  const regexFindings = extractSocialLinksAndEmails(allLinks, combinedMarkdown);
  const facts: CompanyProfileFacts = buildProfileFacts({
    profile,
    // Pages quote customers and partners, so only addresses on the company's own domain count.
    regexEmails: regexFindings.emails.filter((email) =>
      isEmailOnSite(email, homepageUrl),
    ),
    regexLinkedinUrl: regexFindings.linkedinUrl,
    regexXUrl: regexFindings.xUrl,
    technologies: detectTechnologies(homepageDocument.rawHtml),
    openRoles,
    fallbackSummary: extractSummaryFromMarkdown(
      homepageDocument.markdown,
      homepageDocument.metadata?.description ||
        homepageDocument.metadata?.ogDescription,
    ),
  });
  const scrapedAt = new Date().toISOString();

  await updateCompany(companyId, {
    ...buildCompanyPatch(company, facts),
    firecrawlLastScrapedAt: scrapedAt,
    firecrawlEnrichmentStatus: 'COMPLETED',
    firecrawlEnrichmentError: extractionWarning
      ? truncateText(extractionWarning, 500)
      : '',
  });

  const pagesScraped = 1 + subpages.length;
  const webScrapeId = await upsertCompanyWebScrape({
    name: truncateText(
      `Enrichment: ${company.name ?? extractHostnameLabel(homepageUrl)}`,
      200,
    ),
    url: homepageUrl,
    operation: 'ENRICH',
    status: 'COMPLETED',
    summary: facts.summary ?? '',
    markdown: truncateText(combinedMarkdown, 50_000),
    discoveredLinks: formatLinksForStorage(allLinks),
    pageCount: pagesScraped,
    httpStatusCode:
      typeof homepageDocument.metadata?.statusCode === 'number'
        ? homepageDocument.metadata.statusCode
        : 200,
    metadataJson: truncateText(
      JSON.stringify({
        engine,
        profile,
        keyPages,
        technologies: facts.technologies,
        emails: facts.contactEmails,
        openRoles,
        extractionWarning,
        pageTitle: homepageDocument.metadata?.title,
        pageDescription: homepageDocument.metadata?.description,
      }),
      10_000,
    ),
    scrapedAt,
    companyId,
  }).catch(() => undefined);

  let peopleCreated: number | undefined;

  if (
    (input.discoverPeople ?? settings.discoverPeople) &&
    runRemainingMs() > MIN_PEOPLE_BUDGET_MS
  ) {
    const people = await findPeopleForCompany({
      companyId,
      keyPages,
      knownEmails: facts.contactEmails,
      timeoutMs:
        runRemainingMs(AI_TIMEOUT_MS + WATCH_RESERVE_MS) - WATCH_RESERVE_MS,
    }).catch(() => null);

    peopleCreated = people?.created;
  }

  let trackedPages: number | undefined;

  if (settings.autoTrackPages) {
    const watched = await watchCompany(
      { companyId, watch: true },
      { keyPages, isAutomatic: true },
    ).catch(() => null);

    trackedPages = watched?.activePages;
  }

  const name = company.name ?? extractHostnameLabel(homepageUrl);
  const filledFields = Object.keys(profile).length;

  return {
    success: true,
    status: 200,
    message: `Enriched ${name}: ${filledFields} profile fields from ${pagesScraped} page(s)${isNonEmptyString(extractionWarning) ? ` (warning: ${extractionWarning})` : ''}.`,
    companyId,
    companyName: name,
    url: homepageUrl,
    summary: facts.summary,
    industry: facts.industry,
    businessModel: facts.businessModel,
    pricingModel: facts.pricingModel,
    startingPrice: facts.startingPrice,
    products: facts.products,
    targetCustomers: facts.targetCustomers,
    foundedYear: facts.foundedYear,
    employeeCount: facts.employeeCount,
    headquarters: facts.headquarters,
    technologies: facts.technologies,
    openRoles,
    linkedinUrl: facts.linkedinUrl,
    xUrl: facts.xUrl,
    emails: facts.contactEmails,
    keyPages,
    pagesScraped,
    engine,
    extractionWarning,
    peopleCreated,
    trackedPages,
    webScrapeId,
  };
};
