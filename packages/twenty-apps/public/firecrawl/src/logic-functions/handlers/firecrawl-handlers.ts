import {
  type CrawlInput,
  type CrawlStatusInput,
  type EnrichCompanyInput,
  type MapInput,
  type ScrapeInput,
  type SearchInput,
} from 'src/types/firecrawl.types';
import { enrichCompany } from 'src/enrichment/enrich-company';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import {
  buildFirecrawlWebhook,
  registerFirecrawlJob,
} from 'src/jobs/firecrawl-job-registry';
import { FIRST_POLL_DELAY_MS } from 'src/monitoring/page-checks';
import {
  createWebScrapeRecord,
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
  normalizeTargetUrl,
} from 'src/utils/firecrawl-client';
import {
  combineCrawledDocumentsMarkdown,
  extractHostnameLabel,
  extractSummaryFromMarkdown,
  formatLinksForStorage,
  normalizeMapLinks,
  normalizeSearchResults,
  truncateText,
} from 'src/utils/format-helpers';
import { createRunBudget, sleep, toErrorMessage } from 'src/utils/run-budget';

const MAX_RETURNED_MARKDOWN = 25_000;
const CRAWL_POLL_INTERVAL_MS = 2_000;
const CRAWL_START_TIMEOUT_MS = 15_000;
const CRAWL_STATUS_TIMEOUT_MS = 10_000;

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

export const handleCrawl = async (
  input: CrawlInput,
  context: { workspaceId?: string } = {},
) => {
  try {
    const targetUrl = normalizeTargetUrl(input.url);
    const remainingMs = createRunBudget();
    const startResponse = await firecrawlStartCrawl({
      webhook:
        input.saveToCrm !== false
          ? await buildFirecrawlWebhook(context.workspaceId)
          : undefined,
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
        message:
          startResponse.error ?? `Failed to start crawl for ${targetUrl}`,
        error:
          startResponse.error ?? 'Firecrawl did not return a crawl job ID.',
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

      // The record is finished in the background once Firecrawl completes the crawl.
      if (crmStatus === 'RUNNING' && webScrapeId) {
        await registerFirecrawlJob({
          jobId,
          kind: 'crawl',
          apiType: 'crawl',
          webScrapeId,
          companyId: input.companyId,
        })
          .then(() =>
            enqueueBackgroundJobs([{ action: 'poll', jobId, attempt: 1 }], {
              delayMs: FIRST_POLL_DELAY_MS,
            }),
          )
          .catch(() => undefined);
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

export const handleEnrichCompany = async (input: EnrichCompanyInput) =>
  enrichCompany(input);
