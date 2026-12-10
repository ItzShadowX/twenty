import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useFrontComponentExecutionContext,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FirecrawlMark } from 'src/front-components/components/firecrawl-mark';
import {
  formatTimestamp,
  readInputValue,
  sharedStyles,
  theme,
} from 'src/front-components/styles/firecrawl-theme';
import { executeFirecrawlAction } from 'src/front-components/utils/execute-firecrawl-action.util';

type CompanyData = {
  id: string;
  name?: string | null;
  domainName?: { primaryLinkUrl?: string | null } | null;
  firecrawlSummary?: string | null;
  firecrawlLastScrapedAt?: string | null;
};

type WebScrapeItem = {
  id: string;
  name?: string | null;
  url?: string | null;
  operation?: string | null;
  status?: string | null;
  summary?: string | null;
  markdown?: string | null;
  discoveredLinks?: string | null;
  pageCount?: number | null;
  externalJobId?: string | null;
  scrapedAt?: string | null;
};

type ActionResult = {
  success: boolean;
  message?: string;
  error?: string;
};

const extractCompany = (response: unknown): CompanyData | null => {
  if (!response || typeof response !== 'object') return null;
  const env = response as Record<string, unknown>;
  const data =
    env.data && typeof env.data === 'object'
      ? (env.data as Record<string, unknown>)
      : env;

  if (data.company && typeof data.company === 'object') {
    return data.company as CompanyData;
  }

  return 'id' in data ? (data as CompanyData) : null;
};

const extractWebScrapes = (response: unknown): WebScrapeItem[] => {
  if (!response || typeof response !== 'object') return [];
  const env = response as Record<string, unknown>;
  const data =
    env.data && typeof env.data === 'object'
      ? (env.data as Record<string, unknown>)
      : env;

  if (Array.isArray(data.webScrapes)) {
    return data.webScrapes as WebScrapeItem[];
  }

  return [];
};

const CompanyFirecrawlTab = () => {
  const companyId = useFrontComponentExecutionContext(
    (context) =>
      context.recordId ??
      (context.selectedRecordIds.length === 1
        ? context.selectedRecordIds[0]
        : null),
  );

  const [company, setCompany] = useState<CompanyData | null>(null);
  const [scrapes, setScrapes] = useState<WebScrapeItem[]>([]);
  const [customUrl, setCustomUrl] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningAction, setRunningAction] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!companyId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const client = new RestApiClient();
      const [companyResp, scrapesResp] = await Promise.all([
        client.get<unknown>(`/rest/companies/${encodeURIComponent(companyId)}`),
        client.get<unknown>('/rest/webScrapes', {
          query: {
            filter: `companyId[eq]:"${companyId}"`,
            order_by: 'createdAt[DescNullsLast]',
            limit: 20,
          },
        }),
      ]);

      const loadedCompany = extractCompany(companyResp);

      setCompany(loadedCompany);
      setScrapes(extractWebScrapes(scrapesResp));

      const domainUrl = loadedCompany?.domainName?.primaryLinkUrl;

      if (domainUrl) {
        setCustomUrl((currentUrl) => currentUrl || domainUrl);
      }
    } catch {
      await enqueueSnackbar({
        message: 'Failed to load company Firecrawl history.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runAction = async (
    label: string,
    action: string,
    params: Record<string, unknown>,
  ) => {
    setRunningAction(label);

    try {
      const result = await executeFirecrawlAction<ActionResult>(
        action,
        params,
      );

      await enqueueSnackbar({
        message:
          result.message ??
          result.error ??
          (result.success ? `${label} completed.` : `${label} failed.`),
        variant: result.success ? 'success' : 'error',
      });

      if (result.success) {
        await loadData();
      }
    } catch (error) {
      await enqueueSnackbar({
        message: error instanceof Error ? error.message : `${label} failed.`,
        variant: 'error',
      });
    } finally {
      setRunningAction(null);
    }
  };

  if (!companyId) {
    return (
      <div style={sharedStyles.page}>
        <p style={sharedStyles.mutedText}>Open a Company record to use Firecrawl.</p>
      </div>
    );
  }

  const targetUrl =
    customUrl.trim() || company?.domainName?.primaryLinkUrl?.trim() || '';

  return (
    <div style={sharedStyles.page}>
      <div style={sharedStyles.card}>
        <div style={{ ...sharedStyles.rowBetween, marginBottom: theme.spacing3 }}>
          <div>
            <h3 style={{ ...sharedStyles.row, flexWrap: 'nowrap', margin: 0, fontSize: theme.sizeMd, fontWeight: theme.weightSemiBold }}>
              <FirecrawlMark size={18} />
              Firecrawl Web Intelligence
            </h3>
            <p style={{ ...sharedStyles.mutedText, marginTop: '2px' }}>
              Last scraped: {formatTimestamp(company?.firecrawlLastScrapedAt)}
            </p>
          </div>
          <div style={sharedStyles.row}>
            <button
              type="button"
              style={{
                ...sharedStyles.buttonPrimary,
                ...(runningAction ? sharedStyles.buttonDisabled : {}),
              }}
              disabled={Boolean(runningAction) || !company?.domainName?.primaryLinkUrl}
              onClick={() =>
                runAction('Enrich Website', 'enrich-company', {
                  companyId,
                  includeSubpages: true,
                  maxPages: 1,
                })
              }
            >
              {runningAction === 'Enrich Website' ? 'Enriching...' : 'Enrich Website'}
            </button>
            <button
              type="button"
              style={sharedStyles.buttonSecondary}
              disabled={Boolean(runningAction)}
              onClick={loadData}
            >
              Refresh
            </button>
          </div>
        </div>

        {company?.firecrawlSummary && (
          <div style={{ ...sharedStyles.subtleCard, marginBottom: theme.spacing3 }}>
            <div style={{ ...sharedStyles.label, marginBottom: '4px' }}>
              Website Summary
            </div>
            <p style={{ margin: 0, fontSize: theme.sizeSm, color: theme.fontPrimary }}>
              {company.firecrawlSummary}
            </p>
          </div>
        )}

        <div style={{ display: 'flex', gap: theme.spacing2, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={customUrl}
            onChange={(event) => setCustomUrl(readInputValue(event))}
            placeholder="https://company-domain.com"
            style={{ ...sharedStyles.input, flex: 1, minWidth: '220px' }}
          />
          <button
            type="button"
            style={{
              ...sharedStyles.buttonSecondary,
              ...(runningAction ? sharedStyles.buttonDisabled : {}),
            }}
            disabled={Boolean(runningAction) || !targetUrl}
            onClick={() =>
              runAction('Scrape', 'scrape', {
                url: targetUrl,
                onlyMainContent: true,
                includeLinks: true,
                saveToCrm: true,
                companyId,
              })
            }
          >
            {runningAction === 'Scrape' ? 'Scraping...' : 'Scrape Page'}
          </button>
          <button
            type="button"
            style={{
              ...sharedStyles.buttonSecondary,
              ...(runningAction ? sharedStyles.buttonDisabled : {}),
            }}
            disabled={Boolean(runningAction) || !targetUrl}
            onClick={() =>
              runAction('Map', 'map', {
                url: targetUrl,
                limit: 30,
                saveToCrm: true,
                companyId,
              })
            }
          >
            {runningAction === 'Map' ? 'Mapping...' : 'Map URLs'}
          </button>
          <button
            type="button"
            style={{
              ...sharedStyles.buttonSecondary,
              ...(runningAction ? sharedStyles.buttonDisabled : {}),
            }}
            disabled={Boolean(runningAction) || !targetUrl}
            onClick={() =>
              runAction('Crawl', 'crawl', {
                url: targetUrl,
                limit: 5,
                maxDiscoveryDepth: 2,
                waitForCompletion: true,
                saveToCrm: true,
                companyId,
              })
            }
          >
            {runningAction === 'Crawl' ? 'Crawling...' : 'Crawl (5 pages)'}
          </button>
        </div>
      </div>

      <div style={sharedStyles.card}>
        <div style={{ ...sharedStyles.rowBetween, marginBottom: theme.spacing3 }}>
          <strong style={{ fontSize: theme.sizeSm }}>
            Captured Web Scrapes ({scrapes.length})
          </strong>
        </div>

        {loading ? (
          <p style={sharedStyles.mutedText}>Loading scrapes...</p>
        ) : scrapes.length === 0 ? (
          <p style={sharedStyles.mutedText}>
            No web scrapes recorded for this company yet. Click Enrich Website or Scrape Page above to capture content.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing2 }}>
            {scrapes.map((item) => {
              const isExpanded = expandedId === item.id;

              return (
                <div key={item.id} style={sharedStyles.subtleCard}>
                  <div style={sharedStyles.rowBetween}>
                    <div style={sharedStyles.row}>
                      <span style={sharedStyles.pill}>{item.operation ?? 'SCRAPE'}</span>
                      <span
                        style={{
                          ...sharedStyles.pill,
                          color:
                            item.status === 'COMPLETED'
                              ? theme.green
                              : item.status === 'FAILED'
                                ? theme.red
                                : theme.blue,
                        }}
                      >
                        {item.status ?? 'COMPLETED'}
                      </span>
                      <strong style={{ fontSize: theme.sizeSm }}>
                        {item.name ?? item.url ?? 'Web Scrape'}
                      </strong>
                    </div>
                    <div style={sharedStyles.row}>
                      <span style={{ fontSize: theme.sizeXs, color: theme.fontTertiary }}>
                        {formatTimestamp(item.scrapedAt)}
                      </span>
                      {item.status === 'RUNNING' && item.externalJobId && (
                        <button
                          type="button"
                          style={{ ...sharedStyles.buttonSecondary, height: '24px', fontSize: theme.sizeXs }}
                          disabled={Boolean(runningAction)}
                          onClick={() =>
                            runAction('Sync Crawl', 'crawl-status', {
                              jobId: item.externalJobId,
                              webScrapeId: item.id,
                            })
                          }
                        >
                          Sync Status
                        </button>
                      )}
                      <button
                        type="button"
                        style={{ ...sharedStyles.buttonSecondary, height: '24px', fontSize: theme.sizeXs }}
                        onClick={() =>
                          setExpandedId(isExpanded ? null : item.id)
                        }
                      >
                        {isExpanded ? 'Hide' : 'Preview'}
                      </button>
                    </div>
                  </div>
                  {item.summary && (
                    <p style={{ ...sharedStyles.mutedText, marginTop: theme.spacing1 }}>
                      {item.summary}
                    </p>
                  )}
                  {isExpanded && item.markdown && (
                    <div style={{ marginTop: theme.spacing2 }}>
                      <pre style={sharedStyles.markdownPre}>{item.markdown}</pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.companyTabFrontComponent,
  name: 'company-firecrawl-tab',
  description:
    'Company record page tab for running Firecrawl enrichment, scrapes, site maps, and crawls.',
  component: CompanyFirecrawlTab,
});
