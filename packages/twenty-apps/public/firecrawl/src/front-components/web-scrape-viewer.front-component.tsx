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
  sharedStyles,
  theme,
} from 'src/front-components/styles/firecrawl-theme';

type WebScrapeDetail = {
  id: string;
  name?: string | null;
  url?: string | null;
  operation?: string | null;
  status?: string | null;
  summary?: string | null;
  markdown?: string | null;
  discoveredLinks?: string | null;
  pageCount?: number | null;
  httpStatusCode?: number | null;
  externalJobId?: string | null;
  errorMessage?: string | null;
  scrapedAt?: string | null;
};

const extractRecord = (response: unknown): WebScrapeDetail | null => {
  if (!response || typeof response !== 'object') return null;
  const env = response as Record<string, unknown>;
  const data =
    env.data && typeof env.data === 'object'
      ? (env.data as Record<string, unknown>)
      : env;

  if (data.webScrape && typeof data.webScrape === 'object') {
    return data.webScrape as WebScrapeDetail;
  }

  return 'id' in data ? (data as WebScrapeDetail) : null;
};

const WebScrapeViewer = () => {
  const recordId = useFrontComponentExecutionContext(
    (context) =>
      context.recordId ??
      (context.selectedRecordIds.length === 1
        ? context.selectedRecordIds[0]
        : null),
  );

  const [record, setRecord] = useState<WebScrapeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const loadRecord = useCallback(async () => {
    if (!recordId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const resp = await new RestApiClient().get<unknown>(
        `/rest/webScrapes/${encodeURIComponent(recordId)}`,
      );

      setRecord(extractRecord(resp));
    } catch {
      setRecord(null);
    } finally {
      setLoading(false);
    }
  }, [recordId]);

  useEffect(() => {
    loadRecord();
  }, [loadRecord]);

  const handleSyncCrawl = async () => {
    if (!record?.externalJobId || !recordId) return;
    setSyncing(true);

    try {
      const res = await new RestApiClient().post<{
        success: boolean;
        message?: string;
      }>('/s/firecrawl/execute', {
        action: 'crawl-status',
        params: { jobId: record.externalJobId, webScrapeId: recordId },
      });

      await enqueueSnackbar({
        message: res.message ?? 'Crawl status refreshed.',
        variant: res.success ? 'success' : 'error',
      });
      await loadRecord();
    } finally {
      setSyncing(false);
    }
  };

  if (loading) {
    return (
      <div style={sharedStyles.page}>
        <p style={sharedStyles.mutedText}>Loading captured content...</p>
      </div>
    );
  }

  if (!record) {
    return (
      <div style={sharedStyles.page}>
        <p style={sharedStyles.mutedText}>
          Select a Web Scrape record to preview its captured Markdown and links.
        </p>
      </div>
    );
  }

  const parsedLinks = (record.discoveredLinks ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div style={sharedStyles.page}>
      <div style={{ maxWidth: '880px', margin: '0 auto' }}>
        <div style={sharedStyles.card}>
          <div style={{ ...sharedStyles.rowBetween, marginBottom: theme.spacing2 }}>
            <div style={sharedStyles.row}>
              <span style={sharedStyles.pill}>{record.operation ?? 'SCRAPE'}</span>
              <span
                style={{
                  ...sharedStyles.pill,
                  color:
                    record.status === 'COMPLETED'
                      ? theme.green
                      : record.status === 'FAILED'
                        ? theme.red
                        : theme.blue,
                }}
              >
                {record.status ?? 'COMPLETED'}
              </span>
              {typeof record.httpStatusCode === 'number' && (
                <span style={sharedStyles.pill}>HTTP {record.httpStatusCode}</span>
              )}
              {typeof record.pageCount === 'number' && (
                <span style={sharedStyles.pill}>{record.pageCount} page(s)</span>
              )}
            </div>
            <div style={sharedStyles.row}>
              {record.status === 'RUNNING' && record.externalJobId && (
                <button
                  type="button"
                  style={sharedStyles.buttonPrimary}
                  disabled={syncing}
                  onClick={handleSyncCrawl}
                >
                  {syncing ? 'Syncing...' : 'Refresh Crawl'}
                </button>
              )}
              <button
                type="button"
                style={sharedStyles.buttonSecondary}
                onClick={loadRecord}
              >
                Reload
              </button>
            </div>
          </div>

          <h2 style={{ ...sharedStyles.row, flexWrap: 'nowrap', margin: `0 0 ${theme.spacing1}`, fontSize: theme.sizeLg, fontWeight: theme.weightSemiBold }}>
            <FirecrawlMark size={20} />
            {record.name ?? 'Web Scrape'}
          </h2>
          {record.url && (
            <div style={{ marginBottom: theme.spacing2 }}>
              {/^https?:\/\//i.test(record.url) ? (
                <a
                  href={record.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={sharedStyles.link}
                >
                  {record.url}
                </a>
              ) : (
                <span style={sharedStyles.mutedText}>Query: {record.url}</span>
              )}
            </div>
          )}
          <p style={sharedStyles.mutedText}>
            Captured: {formatTimestamp(record.scrapedAt)}
          </p>

          {record.errorMessage && (
            <p style={{ color: theme.fontDanger, fontSize: theme.sizeSm, marginTop: theme.spacing2 }}>
              Error: {record.errorMessage}
            </p>
          )}
          {record.summary && (
            <div style={{ ...sharedStyles.subtleCard, marginTop: theme.spacing3 }}>
              <div style={{ ...sharedStyles.label, marginBottom: '4px' }}>Summary</div>
              <p style={{ margin: 0, fontSize: theme.sizeSm }}>{record.summary}</p>
            </div>
          )}
        </div>

        <div style={sharedStyles.card}>
          <div style={{ ...sharedStyles.label, marginBottom: theme.spacing2 }}>
            Captured Markdown
          </div>
          {record.markdown ? (
            <pre style={{ ...sharedStyles.markdownPre, maxHeight: '560px' }}>
              {record.markdown}
            </pre>
          ) : (
            <p style={sharedStyles.mutedText}>No Markdown content captured.</p>
          )}
        </div>

        {parsedLinks.length > 0 && (
          <div style={sharedStyles.card}>
            <div style={{ ...sharedStyles.label, marginBottom: theme.spacing2 }}>
              Discovered Links ({parsedLinks.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '260px', overflow: 'auto' }}>
              {parsedLinks.map((url) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={sharedStyles.link}
                >
                  {url}
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.webScrapeViewerFrontComponent,
  name: 'web-scrape-viewer',
  description:
    'Renders captured Firecrawl Markdown, summary, metadata, and discovered links on a Web Scrape record page.',
  component: WebScrapeViewer,
});
