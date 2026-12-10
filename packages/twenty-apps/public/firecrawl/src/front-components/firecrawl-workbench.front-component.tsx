import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import { enqueueSnackbar } from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FirecrawlMark } from 'src/front-components/components/firecrawl-mark';
import {
  readCheckboxValue,
  readInputValue,
  sharedStyles,
  theme,
} from 'src/front-components/styles/firecrawl-theme';
import { type FirecrawlHealthResult } from 'src/types/firecrawl.types';

type ActiveTab = 'scrape' | 'map' | 'crawl' | 'search';

type ExecuteResponse = {
  success: boolean;
  message?: string;
  error?: string;
  title?: string;
  url?: string;
  summary?: string;
  markdown?: string;
  links?: Array<string | { url: string; title?: string; description?: string }>;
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

const FirecrawlWorkbench = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('scrape');
  const [health, setHealth] = useState<FirecrawlHealthResult | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [running, setRunning] = useState(false);

  const [scrapeUrl, setScrapeUrl] = useState('https://example.com');
  const [onlyMainContent, setOnlyMainContent] = useState(true);
  const [saveToCrm, setSaveToCrm] = useState(true);

  const [mapUrl, setMapUrl] = useState('https://twenty.com');
  const [mapSearch, setMapSearch] = useState('');
  const [mapLimit, setMapLimit] = useState('30');

  const [crawlUrl, setCrawlUrl] = useState('https://example.com');
  const [crawlLimit, setCrawlLimit] = useState('5');
  const [crawlDepth, setCrawlDepth] = useState('2');

  const [searchQuery, setSearchQuery] = useState('Twenty open source CRM');
  const [searchLimit, setSearchLimit] = useState('5');
  const [searchScrapeContent, setSearchScrapeContent] = useState(false);

  const [output, setOutput] = useState<ExecuteResponse | null>(null);

  const refreshHealth = useCallback(async () => {
    setCheckingHealth(true);

    try {
      const response = await new RestApiClient().post<FirecrawlHealthResult>(
        '/s/firecrawl/execute',
        { action: 'health' },
      );

      setHealth(response);
    } catch (error) {
      setHealth({
        success: false,
        baseUrl: 'http://firecrawl:3002',
        livenessOk: false,
        readinessOk: false,
        latencyMs: 0,
        error:
          error instanceof Error
            ? error.message
            : 'Unable to reach Firecrawl route.',
      });
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const executeAction = async (
    action: string,
    params: Record<string, unknown>,
  ) => {
    setRunning(true);
    setOutput(null);

    try {
      const result = await new RestApiClient().post<ExecuteResponse>(
        '/s/firecrawl/execute',
        { action, params },
      );

      setOutput(result);

      await enqueueSnackbar({
        message:
          result.message ??
          (result.success ? 'Firecrawl action completed.' : 'Action failed.'),
        variant: result.success ? 'success' : 'error',
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Firecrawl request failed.';

      setOutput({ success: false, error: message, message });
      await enqueueSnackbar({ message, variant: 'error' });
    } finally {
      setRunning(false);
    }
  };

  const tabButtonStyle = (tab: ActiveTab) => ({
    ...sharedStyles.buttonSecondary,
    background: activeTab === tab ? theme.bgPrimary : theme.bgSecondary,
    color: activeTab === tab ? theme.blue : theme.fontSecondary,
    borderColor: activeTab === tab ? theme.blue : theme.borderMedium,
  });

  const normalizedLinks = (output?.links ?? []).map((item) =>
    typeof item === 'string' ? { url: item } : item,
  );

  return (
    <div style={sharedStyles.page}>
      <div style={{ maxWidth: '920px', margin: '0 auto' }}>
        <div style={{ ...sharedStyles.rowBetween, marginBottom: theme.spacing4 }}>
          <div>
            <h2 style={{ ...sharedStyles.row, flexWrap: 'nowrap', margin: 0, fontSize: theme.sizeLg, fontWeight: theme.weightSemiBold }}>
              <FirecrawlMark size={24} />
              Firecrawl Workbench
            </h2>
            <p style={{ ...sharedStyles.mutedText, marginTop: theme.spacing1 }}>
              Self-hosted web scraping, site mapping, multi-page crawling, and search inside Twenty.
            </p>
          </div>
          <div style={sharedStyles.row}>
            <span
              style={{
                ...sharedStyles.pill,
                color: health?.success ? theme.green : theme.red,
              }}
            >
              {checkingHealth
                ? 'Checking status...'
                : health?.success
                  ? `Connected (${health.latencyMs}ms)`
                  : 'Unreachable'}
            </span>
            <button
              type="button"
              style={sharedStyles.buttonSecondary}
              onClick={refreshHealth}
              disabled={checkingHealth}
            >
              Test Connection
            </button>
          </div>
        </div>

        <div style={sharedStyles.card}>
          <div style={{ ...sharedStyles.rowBetween, marginBottom: theme.spacing3 }}>
            <div style={sharedStyles.row}>
              <button
                type="button"
                style={tabButtonStyle('scrape')}
                onClick={() => {
                  setActiveTab('scrape');
                  setOutput(null);
                }}
              >
                Scrape URL
              </button>
              <button
                type="button"
                style={tabButtonStyle('map')}
                onClick={() => {
                  setActiveTab('map');
                  setOutput(null);
                }}
              >
                Map Site
              </button>
              <button
                type="button"
                style={tabButtonStyle('crawl')}
                onClick={() => {
                  setActiveTab('crawl');
                  setOutput(null);
                }}
              >
                Crawl Site
              </button>
              <button
                type="button"
                style={tabButtonStyle('search')}
                onClick={() => {
                  setActiveTab('search');
                  setOutput(null);
                }}
              >
                Web Search
              </button>
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: theme.sizeXs,
                color: theme.fontSecondary,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={saveToCrm}
                onChange={(event) => setSaveToCrm(readCheckboxValue(event))}
              />
              Save to Web Scrapes
            </label>
          </div>

          {activeTab === 'scrape' && (
            <div>
              <div style={sharedStyles.fieldGroup}>
                <label htmlFor="fc-scrape-url" style={sharedStyles.label}>
                  Target URL
                </label>
                <input
                  id="fc-scrape-url"
                  type="text"
                  value={scrapeUrl}
                  onChange={(event) => setScrapeUrl(readInputValue(event))}
                  placeholder="https://example.com"
                  style={sharedStyles.input}
                />
              </div>
              <div style={sharedStyles.rowBetween}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: theme.sizeXs,
                    color: theme.fontSecondary,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={onlyMainContent}
                    onChange={(event) =>
                      setOnlyMainContent(readCheckboxValue(event))
                    }
                  />
                  Extract main content only
                </label>
                <button
                  type="button"
                  style={{
                    ...sharedStyles.buttonPrimary,
                    ...(running ? sharedStyles.buttonDisabled : {}),
                  }}
                  disabled={running || !scrapeUrl.trim()}
                  onClick={() =>
                    executeAction('scrape', {
                      url: scrapeUrl,
                      onlyMainContent,
                      includeLinks: true,
                      saveToCrm,
                    })
                  }
                >
                  {running ? 'Scraping...' : 'Run Scrape'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'map' && (
            <div>
              <div style={sharedStyles.fieldGroup}>
                <label htmlFor="fc-map-url" style={sharedStyles.label}>
                  Website URL
                </label>
                <input
                  id="fc-map-url"
                  type="text"
                  value={mapUrl}
                  onChange={(event) => setMapUrl(readInputValue(event))}
                  placeholder="https://acme.com"
                  style={sharedStyles.input}
                />
              </div>
              <div style={{ display: 'flex', gap: theme.spacing3 }}>
                <div style={{ ...sharedStyles.fieldGroup, flex: 2 }}>
                  <label htmlFor="fc-map-search" style={sharedStyles.label}>
                    Keyword Filter (optional)
                  </label>
                  <input
                    id="fc-map-search"
                    type="text"
                    value={mapSearch}
                    onChange={(event) => setMapSearch(readInputValue(event))}
                    placeholder="pricing, docs, about"
                    style={sharedStyles.input}
                  />
                </div>
                <div style={{ ...sharedStyles.fieldGroup, flex: 1 }}>
                  <label htmlFor="fc-map-limit" style={sharedStyles.label}>
                    Max URLs
                  </label>
                  <input
                    id="fc-map-limit"
                    type="number"
                    value={mapLimit}
                    onChange={(event) => setMapLimit(readInputValue(event))}
                    style={sharedStyles.input}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  style={{
                    ...sharedStyles.buttonPrimary,
                    ...(running ? sharedStyles.buttonDisabled : {}),
                  }}
                  disabled={running || !mapUrl.trim()}
                  onClick={() =>
                    executeAction('map', {
                      url: mapUrl,
                      search: mapSearch || undefined,
                      limit: Number(mapLimit) || 30,
                      saveToCrm,
                    })
                  }
                >
                  {running ? 'Mapping...' : 'Map Website'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'crawl' && (
            <div>
              <div style={sharedStyles.fieldGroup}>
                <label htmlFor="fc-crawl-url" style={sharedStyles.label}>
                  Start URL
                </label>
                <input
                  id="fc-crawl-url"
                  type="text"
                  value={crawlUrl}
                  onChange={(event) => setCrawlUrl(readInputValue(event))}
                  placeholder="https://docs.example.com"
                  style={sharedStyles.input}
                />
              </div>
              <div style={{ display: 'flex', gap: theme.spacing3 }}>
                <div style={{ ...sharedStyles.fieldGroup, flex: 1 }}>
                  <label htmlFor="fc-crawl-limit" style={sharedStyles.label}>
                    Page Limit
                  </label>
                  <input
                    id="fc-crawl-limit"
                    type="number"
                    value={crawlLimit}
                    onChange={(event) => setCrawlLimit(readInputValue(event))}
                    style={sharedStyles.input}
                  />
                </div>
                <div style={{ ...sharedStyles.fieldGroup, flex: 1 }}>
                  <label htmlFor="fc-crawl-depth" style={sharedStyles.label}>
                    Max Depth
                  </label>
                  <input
                    id="fc-crawl-depth"
                    type="number"
                    value={crawlDepth}
                    onChange={(event) => setCrawlDepth(readInputValue(event))}
                    style={sharedStyles.input}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  style={{
                    ...sharedStyles.buttonPrimary,
                    ...(running ? sharedStyles.buttonDisabled : {}),
                  }}
                  disabled={running || !crawlUrl.trim()}
                  onClick={() =>
                    executeAction('crawl', {
                      url: crawlUrl,
                      limit: Number(crawlLimit) || 5,
                      maxDiscoveryDepth: Number(crawlDepth) || 2,
                      onlyMainContent,
                      waitForCompletion: true,
                      saveToCrm,
                    })
                  }
                >
                  {running ? 'Crawling...' : 'Start Crawl'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'search' && (
            <div>
              <div style={sharedStyles.fieldGroup}>
                <label htmlFor="fc-search-query" style={sharedStyles.label}>
                  Search Query
                </label>
                <input
                  id="fc-search-query"
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(readInputValue(event))}
                  placeholder="Enter search terms"
                  style={sharedStyles.input}
                />
              </div>
              <div style={sharedStyles.rowBetween}>
                <div style={sharedStyles.row}>
                  <input
                    type="number"
                    value={searchLimit}
                    onChange={(event) => setSearchLimit(readInputValue(event))}
                    style={{ ...sharedStyles.input, width: '80px' }}
                  />
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: theme.sizeXs,
                      color: theme.fontSecondary,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={searchScrapeContent}
                      onChange={(event) =>
                        setSearchScrapeContent(readCheckboxValue(event))
                      }
                    />
                    Also scrape Markdown for each result
                  </label>
                </div>
                <button
                  type="button"
                  style={{
                    ...sharedStyles.buttonPrimary,
                    ...(running ? sharedStyles.buttonDisabled : {}),
                  }}
                  disabled={running || !searchQuery.trim()}
                  onClick={() =>
                    executeAction('search', {
                      query: searchQuery,
                      limit: Number(searchLimit) || 5,
                      scrapeContent: searchScrapeContent,
                      saveToCrm,
                    })
                  }
                >
                  {running ? 'Searching...' : 'Search Web'}
                </button>
              </div>
            </div>
          )}
        </div>

        {health && (
          <div style={{ ...sharedStyles.subtleCard, marginBottom: theme.spacing4 }}>
            <div style={sharedStyles.rowBetween}>
              <span style={{ fontSize: theme.sizeXs, color: theme.fontSecondary }}>
                Endpoint: <strong>{health.baseUrl}</strong>
              </span>
              <span style={{ fontSize: theme.sizeXs, color: theme.fontTertiary }}>
                Liveness: {health.livenessOk ? 'OK' : 'DOWN'} · Readiness:{' '}
                {health.readinessOk ? 'OK' : 'DOWN'}
              </span>
            </div>
            {health.error && (
              <p style={{ color: theme.fontDanger, fontSize: theme.sizeXs, margin: '6px 0 0' }}>
                {health.error}
              </p>
            )}
          </div>
        )}

        {output && (
          <div style={sharedStyles.card}>
            <div style={{ ...sharedStyles.rowBetween, marginBottom: theme.spacing3 }}>
              <div style={sharedStyles.row}>
                <strong style={{ fontSize: theme.sizeMd }}>
                  {output.title ?? output.message ?? 'Result'}
                </strong>
                {output.webScrapeId && (
                  <span style={{ ...sharedStyles.pill, color: theme.green }}>
                    Saved to Web Scrapes
                  </span>
                )}
              </div>
              {output.jobId && output.crawlStatus && output.crawlStatus !== 'completed' && (
                <button
                  type="button"
                  style={sharedStyles.buttonSecondary}
                  disabled={running}
                  onClick={() =>
                    executeAction('crawl-status', {
                      jobId: output.jobId,
                      webScrapeId: output.webScrapeId,
                    })
                  }
                >
                  Refresh Crawl Status
                </button>
              )}
            </div>

            {output.error && (
              <p style={{ color: theme.fontDanger, fontSize: theme.sizeSm }}>
                {output.error}
              </p>
            )}

            {output.summary && (
              <p style={{ ...sharedStyles.mutedText, marginBottom: theme.spacing3 }}>
                {output.summary}
              </p>
            )}

            {output.markdown && (
              <div style={{ marginBottom: theme.spacing3 }}>
                <div style={{ ...sharedStyles.label, marginBottom: theme.spacing1 }}>
                  Markdown Output
                </div>
                <pre style={sharedStyles.markdownPre}>{output.markdown}</pre>
              </div>
            )}

            {output.results && output.results.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing2 }}>
                {output.results.map((item) => (
                  <div key={item.url} style={sharedStyles.subtleCard}>
                    <div style={sharedStyles.rowBetween}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={sharedStyles.link}
                      >
                        {item.title || item.url}
                      </a>
                      <button
                        type="button"
                        style={sharedStyles.buttonSecondary}
                        disabled={running}
                        onClick={() => {
                          setActiveTab('scrape');
                          setScrapeUrl(item.url);
                          executeAction('scrape', {
                            url: item.url,
                            onlyMainContent,
                            includeLinks: true,
                            saveToCrm,
                          });
                        }}
                      >
                        Scrape
                      </button>
                    </div>
                    {item.description && (
                      <p style={{ ...sharedStyles.mutedText, marginTop: theme.spacing1 }}>
                        {item.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {normalizedLinks.length > 0 && (
              <div style={{ marginTop: theme.spacing3 }}>
                <div style={{ ...sharedStyles.label, marginBottom: theme.spacing1 }}>
                  Discovered Links ({normalizedLinks.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '240px', overflow: 'auto' }}>
                  {normalizedLinks.slice(0, 50).map((item) => (
                    <div key={item.url} style={sharedStyles.rowBetween}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={sharedStyles.link}
                      >
                        {item.title ? `${item.title} — ${item.url}` : item.url}
                      </a>
                      <button
                        type="button"
                        style={{ ...sharedStyles.buttonSecondary, height: '24px', fontSize: theme.sizeXs }}
                        disabled={running}
                        onClick={() => {
                          setActiveTab('scrape');
                          setScrapeUrl(item.url);
                          executeAction('scrape', {
                            url: item.url,
                            onlyMainContent,
                            includeLinks: true,
                            saveToCrm,
                          });
                        }}
                      >
                        Scrape
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.workbenchFrontComponent,
  name: 'firecrawl-workbench',
  description:
    'Interactive Firecrawl workbench in Workspace Settings for scraping, mapping, crawling, and searching.',
  component: FirecrawlWorkbench,
});
