import {
  type CrawlInput,
  type CrawlStatusInput,
  type EnrichCompanyInput,
  type MapInput,
  type ScrapeInput,
  type SearchInput,
} from 'src/types/firecrawl.types';
import {
  createWebScrapeRecord,
  getCompanyById,
  updateCompanyFirecrawlFields,
  updateWebScrapeRecord,
} from 'src/utils/crm-client';
import {
  checkFirecrawlHealth,
  firecrawlCancelCrawl,
  firecrawlGetCrawlStatus,
  firecrawlMap,
  firecrawlScrape,
  firecrawlSearch,
  firecrawlStartCrawl,
  MAX_REQUEST_TIMEOUT_MS,
  normalizeTargetUrl,
} from 'src/utils/firecrawl-client';
import {
  combineCrawledDocumentsMarkdown,
  extractHostnameLabel,
  extractSocialLinksAndEmails,
  extractSummaryFromMarkdown,
  formatLinksForStorage,
  normalizeMapLinks,
  normalizeSearchResults,
  truncateText,
} from 'src/utils/format-helpers';

const MAX_RETURNED_MARKDOWN = 25_000;
const CRAWL_POLL_INTERVAL_MS = 2_000;
const CRAWL_START_TIMEOUT_MS = 15_000;
const CRAWL_STATUS_TIMEOUT_MS = 10_000;
const ENRICH_MAP_TIMEOUT_MS = 15_000;
const MIN_SUBPAGE_BUDGET_MS = 8_000;

// Remaining Firecrawl time for one run, leaving room to save the result before
// the 60s logic function timeout.
const createRunBudget = () => {
  const endsAt = Date.now() + MAX_REQUEST_TIMEOUT_MS;

  return (capMs: number = MAX_REQUEST_TIMEOUT_MS) =>
    Math.min(Math.max(endsAt - Date.now(), 0), capMs);
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const handleHealthCheck = async () => checkFirecrawlHealth();

export const handleScrape = async (input: ScrapeInput) => {
  try {
    const targetUrl = normalizeTargetUrl(input.url);
    const response = await firecrawlScrape({
      url: targetUrl,
      onlyMainContent: input.onlyMainContent,
      includeLinks: input.includeLinks,
      waitFor: input.waitFor,
      includeTags: input.includeTags,
      excludeTags: input.excludeTags,
    });

    if (!response.success || !response.data) {
      return {
        success: false,
        status: 502,
        message: response.error ?? `Failed to scrape ${targetUrl}`,
        error: response.error ?? 'Firecrawl returned an empty scrape payload.',
      };
    }

    const doc = response.data;
    const title =
      doc.metadata?.title ||
      doc.metadata?.ogTitle ||
      extractHostnameLabel(targetUrl);
    const markdown = doc.markdown ?? '';
    const summary = extractSummaryFromMarkdown(
      markdown,
      doc.metadata?.description || doc.metadata?.ogDescription,
    );
    const links = Array.isArray(doc.links) ? doc.links : [];
    const statusCode =
      typeof doc.metadata?.statusCode === 'number'
        ? doc.metadata.statusCode
        : 200;
    const scrapedAt = new Date().toISOString();

    let webScrapeId: string | undefined;

    if (input.saveToCrm !== false) {
      webScrapeId = await createWebScrapeRecord({
        name: truncateText(title, 200),
        url: targetUrl,
        operation: 'SCRAPE',
        status: 'COMPLETED',
        summary,
        markdown: truncateText(markdown, 50_000),
        discoveredLinks: formatLinksForStorage(links),
        pageCount: 1,
        httpStatusCode: statusCode,
        metadataJson: doc.metadata
          ? truncateText(JSON.stringify(doc.metadata), 10_000)
          : undefined,
        scrapedAt,
        companyId: input.companyId,
        personId: input.personId,
      });

      if (input.companyId) {
        await updateCompanyFirecrawlFields(input.companyId, {
          firecrawlLastScrapedAt: scrapedAt,
          ...(summary ? { firecrawlSummary: summary } : {}),
        }).catch(() => undefined);
      }
    }

    return {
      success: true,
      status: 200,
      message: `Scraped ${title} (${markdown.length} chars, ${links.length} links)`,
      url: targetUrl,
      title,
      summary,
      markdown: truncateText(markdown, MAX_RETURNED_MARKDOWN),
      links: links.slice(0, 100),
      httpStatusCode: statusCode,
      metadata: doc.metadata ?? {},
      webScrapeId,
    };
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Scrape failed: ${message}`,
      error: message,
    };
  }
};

export const handleMap = async (input: MapInput) => {
  try {
    const targetUrl = normalizeTargetUrl(input.url);
    const response = await firecrawlMap({
      url: targetUrl,
      search: input.search,
      limit: input.limit,
      includeSubdomains: input.includeSubdomains,
    });

    if (!response.success) {
      return {
        success: false,
        status: 502,
        message: response.error ?? `Failed to map ${targetUrl}`,
        error: response.error ?? 'Firecrawl map failed.',
      };
    }

    const mapped = normalizeMapLinks(response.links);
    const urls = mapped.map((item) => item.url);
    const host = extractHostnameLabel(targetUrl);
    const scrapedAt = new Date().toISOString();

    let webScrapeId: string | undefined;

    if (input.saveToCrm) {
      const markdownList = mapped
        .map((item) =>
          item.title ? `- [${item.title}](${item.url})` : `- ${item.url}`,
        )
        .join('\n');

      webScrapeId = await createWebScrapeRecord({
        name: truncateText(
          `Site Map: ${host}${input.search ? ` (${input.search})` : ''}`,
          200,
        ),
        url: targetUrl,
        operation: 'MAP',
        status: 'COMPLETED',
        summary: `Discovered ${urls.length} URLs on ${host}${input.search ? ` matching "${input.search}"` : ''}.`,
        markdown: truncateText(markdownList, 50_000),
        discoveredLinks: formatLinksForStorage(urls),
        pageCount: urls.length,
        scrapedAt,
        companyId: input.companyId,
      });
    }

    return {
      success: true,
      status: 200,
      message: `Mapped ${urls.length} URLs on ${host}`,
      url: targetUrl,
      count: urls.length,
      links: mapped,
      webScrapeId,
    };
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Map failed: ${message}`,
      error: message,
    };
  }
};

export const handleCrawl = async (input: CrawlInput) => {
  try {
    const targetUrl = normalizeTargetUrl(input.url);
    const remainingMs = createRunBudget();
    const startResponse = await firecrawlStartCrawl({
      url: targetUrl,
      limit: input.limit,
      maxDiscoveryDepth: input.maxDiscoveryDepth,
      includePaths: input.includePaths,
      excludePaths: input.excludePaths,
      onlyMainContent: input.onlyMainContent,
      timeoutMs: remainingMs(CRAWL_START_TIMEOUT_MS),
    });

    if (!startResponse.success || !startResponse.id) {
      return {
        success: false,
        status: 502,
        message: startResponse.error ?? `Failed to start crawl for ${targetUrl}`,
        error: startResponse.error ?? 'Firecrawl did not return a crawl job ID.',
      };
    }

    const jobId = startResponse.id;
    const host = extractHostnameLabel(targetUrl);
    const shouldWait = input.waitForCompletion !== false;

    let finalStatus = 'scraping';
    let documents: {
      url: string;
      title: string;
      markdown: string;
    }[] = [];
    let combinedMarkdown = '';
    let discoveredLinks: string[] = [];
    let total = 0;
    let completed = 0;

    if (shouldWait) {
      // A job still running when the budget ends is saved as RUNNING with its
      // jobId, so firecrawl_crawl_status can finish it later.
      while (remainingMs() > CRAWL_POLL_INTERVAL_MS + 1_000) {
        await sleep(CRAWL_POLL_INTERVAL_MS);
        const statusResp = await firecrawlGetCrawlStatus(
          jobId,
          remainingMs(CRAWL_STATUS_TIMEOUT_MS),
        ).catch(() => null);

        if (statusResp === null) {
          break;
        }

        finalStatus = statusResp.status ?? 'scraping';
        total = statusResp.total ?? 0;
        completed = statusResp.completed ?? 0;

        if (Array.isArray(statusResp.data) && statusResp.data.length > 0) {
          combinedMarkdown = combineCrawledDocumentsMarkdown(statusResp.data);
          documents = statusResp.data.map((doc, idx) => ({
            url: doc.metadata?.sourceURL || doc.metadata?.url || targetUrl,
            title: doc.metadata?.title || `Page ${idx + 1}`,
            markdown: truncateText(doc.markdown ?? '', 4_000),
          }));
          discoveredLinks = statusResp.data
            .map((doc) => doc.metadata?.sourceURL || doc.metadata?.url || '')
            .filter(Boolean);
        }

        if (
          finalStatus === 'completed' ||
          finalStatus === 'failed' ||
          finalStatus === 'cancelled'
        ) {
          break;
        }
      }
    }

    const crmStatus =
      finalStatus === 'completed'
        ? 'COMPLETED'
        : finalStatus === 'failed' || finalStatus === 'cancelled'
          ? 'FAILED'
          : 'RUNNING';
    const scrapedAt = new Date().toISOString();

    let webScrapeId: string | undefined;

    if (input.saveToCrm !== false) {
      webScrapeId = await createWebScrapeRecord({
        name: truncateText(`Crawl: ${host} (${documents.length} pages)`, 200),
        url: targetUrl,
        operation: 'CRAWL',
        status: crmStatus,
        summary:
          crmStatus === 'COMPLETED'
            ? `Crawled ${documents.length} page(s) on ${host}.`
            : `Crawl job ${jobId} is ${finalStatus} (${completed}/${total || '?'} pages).`,
        markdown: combinedMarkdown,
        discoveredLinks: formatLinksForStorage(discoveredLinks),
        pageCount: documents.length,
        externalJobId: jobId,
        scrapedAt,
        companyId: input.companyId,
      });

      if (input.companyId && crmStatus === 'COMPLETED') {
        await updateCompanyFirecrawlFields(input.companyId, {
          firecrawlLastScrapedAt: scrapedAt,
        }).catch(() => undefined);
      }
    }

    return {
      success: finalStatus !== 'failed',
      status: 200,
      message:
        crmStatus === 'COMPLETED'
          ? `Crawled ${documents.length} page(s) from ${host}`
          : `Crawl job ${jobId} started (status: ${finalStatus}, ${completed}/${total || '?'} pages)`,
      jobId,
      crawlStatus: finalStatus,
      total,
      completed,
      pageCount: documents.length,
      pages: documents,
      markdown: truncateText(combinedMarkdown, MAX_RETURNED_MARKDOWN),
      webScrapeId,
    };
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Crawl failed: ${message}`,
      error: message,
    };
  }
};

export const handleCrawlStatus = async (input: CrawlStatusInput) => {
  try {
    const jobId = input.jobId.trim();

    if (!jobId) {
      return {
        success: false,
        status: 400,
        message: 'jobId is required.',
        error: 'jobId is required.',
      };
    }

    if (input.cancel) {
      const cancelResp = await firecrawlCancelCrawl(jobId);

      if (input.webScrapeId) {
        await updateWebScrapeRecord(input.webScrapeId, {
          status: 'FAILED',
          errorMessage: 'Crawl job cancelled by user.',
        }).catch(() => undefined);
      }

      return {
        success: true,
        status: 200,
        message: `Cancelled crawl job ${jobId}`,
        jobId,
        crawlStatus: cancelResp.status ?? 'cancelled',
      };
    }

    const statusResp = await firecrawlGetCrawlStatus(jobId);
    const docs = Array.isArray(statusResp.data) ? statusResp.data : [];
    const combinedMarkdown = combineCrawledDocumentsMarkdown(docs);
    const urls = docs
      .map((doc) => doc.metadata?.sourceURL || doc.metadata?.url || '')
      .filter(Boolean);
    const crmStatus =
      statusResp.status === 'completed'
        ? 'COMPLETED'
        : statusResp.status === 'failed' || statusResp.status === 'cancelled'
          ? 'FAILED'
          : 'RUNNING';

    if (input.webScrapeId) {
      await updateWebScrapeRecord(input.webScrapeId, {
        status: crmStatus,
        markdown: combinedMarkdown,
        discoveredLinks: formatLinksForStorage(urls),
        pageCount: docs.length,
        scrapedAt: new Date().toISOString(),
        summary: `Crawl ${statusResp.status}: ${docs.length} page(s) captured.`,
      }).catch(() => undefined);
    }

    return {
      success: true,
      status: 200,
      message: `Crawl ${jobId}: ${statusResp.status} (${statusResp.completed ?? docs.length}/${statusResp.total ?? docs.length} pages)`,
      jobId,
      crawlStatus: statusResp.status,
      total: statusResp.total ?? docs.length,
      completed: statusResp.completed ?? docs.length,
      pageCount: docs.length,
      pages: docs.map((doc, idx) => ({
        url: doc.metadata?.sourceURL || doc.metadata?.url || '',
        title: doc.metadata?.title || `Page ${idx + 1}`,
        markdown: truncateText(doc.markdown ?? '', 4_000),
      })),
      markdown: truncateText(combinedMarkdown, MAX_RETURNED_MARKDOWN),
    };
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Crawl status check failed: ${message}`,
      error: message,
    };
  }
};

export const handleSearch = async (input: SearchInput) => {
  try {
    const query = input.query.trim();

    if (!query) {
      return {
        success: false,
        status: 400,
        message: 'Search query is required.',
        error: 'Search query is required.',
      };
    }

    const response = await firecrawlSearch({
      query,
      limit: input.limit,
      scrapeContent: input.scrapeContent,
    });

    if (!response.success) {
      return {
        success: false,
        status: 502,
        message: response.error ?? `Search failed for "${query}"`,
        error: response.error ?? 'Firecrawl search returned an error.',
      };
    }

    const results = normalizeSearchResults(response).map((item) => ({
      title: item.title || item.metadata?.title || item.url,
      url: item.url,
      description: item.description || item.metadata?.description || '',
      markdown: item.markdown ? truncateText(item.markdown, 3_000) : undefined,
    }));

    let webScrapeId: string | undefined;

    if (input.saveToCrm) {
      const digestMarkdown = results
        .map(
          (item, index) =>
            `### ${index + 1}. [${item.title}](${item.url})\n${item.description}${item.markdown ? `\n\n${item.markdown}` : ''}`,
        )
        .join('\n\n---\n\n');

      webScrapeId = await createWebScrapeRecord({
        name: truncateText(`Search: ${query}`, 200),
        url: query,
        operation: 'SEARCH',
        status: 'COMPLETED',
        summary: `Found ${results.length} web result(s) for "${query}".`,
        markdown: truncateText(digestMarkdown, 50_000),
        discoveredLinks: formatLinksForStorage(results.map((item) => item.url)),
        pageCount: results.length,
        scrapedAt: new Date().toISOString(),
        companyId: input.companyId,
        personId: input.personId,
      });
    }

    return {
      success: true,
      status: 200,
      message: `Found ${results.length} result(s) for "${query}"`,
      query,
      count: results.length,
      results,
      webScrapeId,
    };
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Search failed: ${message}`,
      error: message,
    };
  }
};

export const handleEnrichCompany = async (input: EnrichCompanyInput) => {
  try {
    const companyId = input.companyId.trim();

    if (!companyId) {
      return {
        success: false,
        status: 400,
        message: 'companyId is required.',
        error: 'companyId is required.',
      };
    }

    const company = await getCompanyById(companyId);

    if (!company) {
      return {
        success: false,
        status: 404,
        message: `Company ${companyId} was not found.`,
        error: 'Company record not found.',
      };
    }

    const rawDomain = company.domainName?.primaryLinkUrl?.trim();

    if (!rawDomain) {
      return {
        success: false,
        status: 400,
        message: `Company "${company.name ?? companyId}" has no domain URL set.`,
        error: 'Set a Domain Name on the company before enriching with Firecrawl.',
      };
    }

    const homepageUrl = normalizeTargetUrl(rawDomain);
    const remainingMs = createRunBudget();
    const homeScrape = await firecrawlScrape({
      url: homepageUrl,
      onlyMainContent: true,
      includeLinks: true,
      timeoutMs: remainingMs(),
    });

    if (!homeScrape.success || !homeScrape.data) {
      return {
        success: false,
        status: 502,
        message: homeScrape.error ?? `Could not scrape ${homepageUrl}`,
        error: homeScrape.error ?? 'Homepage scrape returned empty content.',
      };
    }

    const scrapedPages: { url: string; title: string; markdown: string }[] = [
      {
        url: homepageUrl,
        title:
          homeScrape.data.metadata?.title ||
          company.name ||
          extractHostnameLabel(homepageUrl),
        markdown: homeScrape.data.markdown ?? '',
      },
    ];

    const allLinks = [...(homeScrape.data.links ?? [])];
    const maxExtraPages =
      input.includeSubpages === false
        ? 0
        : Math.min(Math.max(input.maxPages ?? 1, 0), 3);

    if (maxExtraPages > 0 && remainingMs() > MIN_SUBPAGE_BUDGET_MS) {
      const mapResp = await firecrawlMap({
        url: homepageUrl,
        search: 'about pricing product contact',
        limit: 15,
        timeoutMs: remainingMs(ENRICH_MAP_TIMEOUT_MS),
      }).catch(() => null);

      const candidateUrls = normalizeMapLinks(mapResp?.links)
        .map((item) => item.url)
        .filter((candidate) => {
          if (candidate === homepageUrl) {
            return false;
          }

          return /\/(about|company|pricing|product|services|contact)/i.test(
            candidate,
          );
        })
        .slice(0, maxExtraPages);

      for (const candidateUrl of candidateUrls) {
        if (remainingMs() < MIN_SUBPAGE_BUDGET_MS) {
          break;
        }

        allLinks.push(candidateUrl);
        const subScrape = await firecrawlScrape({
          url: candidateUrl,
          onlyMainContent: true,
          includeLinks: true,
          timeoutMs: remainingMs(),
        }).catch(() => null);

        if (subScrape?.success && subScrape.data?.markdown) {
          scrapedPages.push({
            url: candidateUrl,
            title: subScrape.data.metadata?.title || candidateUrl,
            markdown: subScrape.data.markdown,
          });
          allLinks.push(...(subScrape.data.links ?? []));
        }
      }
    }

    const combinedMarkdown = scrapedPages
      .map(
        (page) =>
          `## ${page.title}\nSource: ${page.url}\n\n${page.markdown.trim()}`,
      )
      .join('\n\n---\n\n');

    const summary = extractSummaryFromMarkdown(
      homeScrape.data.markdown,
      homeScrape.data.metadata?.description ||
        homeScrape.data.metadata?.ogDescription,
    );

    const { linkedinUrl, xUrl, emails } = extractSocialLinksAndEmails(
      allLinks,
      combinedMarkdown,
    );
    const scrapedAt = new Date().toISOString();

    const companyPatch: {
      firecrawlSummary?: string;
      firecrawlLastScrapedAt: string;
      linkedinLink?: { primaryLinkUrl: string; primaryLinkLabel: string };
      xLink?: { primaryLinkUrl: string; primaryLinkLabel: string };
    } = {
      firecrawlLastScrapedAt: scrapedAt,
    };

    if (summary) {
      companyPatch.firecrawlSummary = summary;
    }

    if (
      linkedinUrl &&
      'linkedinLink' in company &&
      !company.linkedinLink?.primaryLinkUrl
    ) {
      companyPatch.linkedinLink = {
        primaryLinkUrl: linkedinUrl,
        primaryLinkLabel: 'LinkedIn',
      };
    }

    if (xUrl && 'xLink' in company && !company.xLink?.primaryLinkUrl) {
      companyPatch.xLink = {
        primaryLinkUrl: xUrl,
        primaryLinkLabel: 'X',
      };
    }

    await updateCompanyFirecrawlFields(companyId, companyPatch);

    const webScrapeId = await createWebScrapeRecord({
      name: truncateText(
        `Enrichment: ${company.name ?? extractHostnameLabel(homepageUrl)}`,
        200,
      ),
      url: homepageUrl,
      operation: 'ENRICH',
      status: 'COMPLETED',
      summary,
      markdown: truncateText(combinedMarkdown, 50_000),
      discoveredLinks: formatLinksForStorage(allLinks),
      pageCount: scrapedPages.length,
      httpStatusCode:
        typeof homeScrape.data.metadata?.statusCode === 'number'
          ? homeScrape.data.metadata.statusCode
          : 200,
      metadataJson: truncateText(
        JSON.stringify({
          ...homeScrape.data.metadata,
          discoveredEmails: emails,
          discoveredLinkedin: linkedinUrl,
          discoveredX: xUrl,
        }),
        10_000,
      ),
      scrapedAt,
      companyId,
    });

    return {
      success: true,
      status: 200,
      message: `Enriched ${company.name ?? homepageUrl} (${scrapedPages.length} page(s), ${emails.length} email(s) found)`,
      companyId,
      companyName: company.name ?? extractHostnameLabel(homepageUrl),
      url: homepageUrl,
      summary,
      pagesScraped: scrapedPages.length,
      linkedinUrl,
      xUrl,
      emails,
      webScrapeId,
    };
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Company enrichment failed: ${message}`,
      error: message,
    };
  }
};
