import { useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  closeSidePanel,
  enqueueSnackbar,
  unmountFrontComponent,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FirecrawlMark } from 'src/front-components/components/firecrawl-mark';
import {
  readInputValue,
  sharedStyles,
  theme,
} from 'src/front-components/styles/firecrawl-theme';

type Mode = 'enrich' | 'scrape' | 'map' | 'crawl';

type ExecuteResult = {
  success: boolean;
  message?: string;
  error?: string;
};

const ScrapeCompanyPanel = () => {
  const selectedRecordIds = useSelectedRecordIds();
  const [mode, setMode] = useState<Mode>('enrich');
  const [crawlLimit, setCrawlLimit] = useState('5');
  const [submitting, setSubmitting] = useState(false);

  const handleClose = () => {
    unmountFrontComponent();
    closeSidePanel();
  };

  const handleRun = async () => {
    if (selectedRecordIds.length === 0) {
      return;
    }

    setSubmitting(true);
    let succeeded = 0;
    let failed = 0;
    let lastError = '';

    try {
      const client = new RestApiClient();

      for (const companyId of selectedRecordIds) {
        try {
          let result: ExecuteResult;

          if (mode === 'enrich') {
            result = await client.post<ExecuteResult>('/s/firecrawl/execute', {
              action: 'enrich-company',
              params: { companyId, includeSubpages: true, maxPages: 1 },
            });
          } else {
            const companyResp = await client.get<{
              data?: {
                company?: {
                  name?: string;
                  domainName?: { primaryLinkUrl?: string };
                };
              };
            }>(`/rest/companies/${encodeURIComponent(companyId)}`);
            const domainUrl =
              companyResp?.data?.company?.domainName?.primaryLinkUrl?.trim();

            if (!domainUrl) {
              failed += 1;
              lastError = 'Company has no domain URL configured.';
              continue;
            }

            result = await client.post<ExecuteResult>('/s/firecrawl/execute', {
              action: mode,
              params: {
                url: domainUrl,
                saveToCrm: true,
                companyId,
                ...(mode === 'crawl'
                  ? {
                      limit: Number(crawlLimit) || 5,
                      waitForCompletion: true,
                    }
                  : {}),
                ...(mode === 'map' ? { limit: 30 } : {}),
              },
            });
          }

          if (result.success) {
            succeeded += 1;
          } else {
            failed += 1;
            lastError = result.error ?? result.message ?? 'Operation failed.';
          }
        } catch (error) {
          failed += 1;
          lastError =
            error instanceof Error ? error.message : 'Request failed.';
        }
      }

      if (succeeded > 0 && failed === 0) {
        await enqueueSnackbar({
          message: `Firecrawl completed for ${succeeded} company record(s).`,
          variant: 'success',
        });
        handleClose();
      } else if (succeeded > 0) {
        await enqueueSnackbar({
          message: `Firecrawl finished: ${succeeded} succeeded, ${failed} failed (${lastError}).`,
          variant: 'warning',
        });
      } else {
        await enqueueSnackbar({
          message: lastError || 'Firecrawl failed for selected companies.',
          variant: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        fontFamily: theme.fontFamily,
        fontSize: theme.sizeSm,
        color: theme.fontPrimary,
        background: theme.bgPrimary,
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          padding: theme.spacing4,
          borderBottom: `1px solid ${theme.borderLight}`,
        }}
      >
        <h2
          style={{
            ...sharedStyles.row,
            flexWrap: 'nowrap',
            margin: 0,
            fontSize: theme.sizeMd,
            fontWeight: theme.weightSemiBold,
          }}
        >
          <FirecrawlMark size={18} />
          Scrape with Firecrawl
        </h2>
        <p style={{ ...sharedStyles.mutedText, marginTop: theme.spacing1 }}>
          Run self-hosted Firecrawl on {selectedRecordIds.length} selected company record(s).
        </p>
      </div>

      <div style={{ flex: 1, padding: theme.spacing4 }}>
        <div style={sharedStyles.fieldGroup}>
          <label htmlFor="fc-panel-mode" style={sharedStyles.label}>
            Operation
          </label>
          <select
            id="fc-panel-mode"
            value={mode}
            onChange={(event) => setMode(readInputValue(event) as Mode)}
            style={sharedStyles.input}
            disabled={submitting}
          >
            <option value="enrich">
              Enrich Website (homepage + key subpage + update Company fields)
            </option>
            <option value="scrape">Scrape Homepage to Markdown</option>
            <option value="map">Map Website URLs</option>
            <option value="crawl">Crawl Website (multi-page)</option>
          </select>
        </div>

        {mode === 'crawl' && (
          <div style={sharedStyles.fieldGroup}>
            <label htmlFor="fc-panel-limit" style={sharedStyles.label}>
              Pages per Company
            </label>
            <input
              id="fc-panel-limit"
              type="number"
              value={crawlLimit}
              onChange={(event) => setCrawlLimit(readInputValue(event))}
              style={sharedStyles.input}
              disabled={submitting}
            />
          </div>
        )}

        <div style={sharedStyles.subtleCard}>
          <p style={sharedStyles.mutedText}>
            Results are saved to the <strong>Web Scrapes</strong> object and linked automatically to each Company.
          </p>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: theme.spacing2,
          padding: theme.spacing3,
          borderTop: `1px solid ${theme.borderLight}`,
        }}
      >
        <button
          type="button"
          style={sharedStyles.buttonSecondary}
          onClick={handleClose}
          disabled={submitting}
        >
          Cancel
        </button>
        <button
          type="button"
          style={{
            ...sharedStyles.buttonPrimary,
            ...(submitting || selectedRecordIds.length === 0
              ? sharedStyles.buttonDisabled
              : {}),
          }}
          onClick={handleRun}
          disabled={submitting || selectedRecordIds.length === 0}
        >
          {submitting ? 'Running...' : 'Run Firecrawl'}
        </button>
      </div>
    </div>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.companyPanelFrontComponent,
  name: 'scrape-company-panel',
  description:
    'Side panel triggered from the Company command menu to enrich, scrape, map, or crawl selected companies.',
  component: ScrapeCompanyPanel,
});
