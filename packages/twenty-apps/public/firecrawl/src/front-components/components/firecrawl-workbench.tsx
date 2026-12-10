import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { useCallback, useEffect, useState } from 'react';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { enqueueSnackbar } from 'twenty-sdk/front-component';
import { themeCssVariables } from 'twenty-ui/theme';

import { FirecrawlConnectionSection } from 'src/front-components/components/firecrawl-connection-section';
import { FirecrawlResultSection } from 'src/front-components/components/firecrawl-result-section';
import {
  type FirecrawlRunForm,
  FirecrawlRunSection,
} from 'src/front-components/components/firecrawl-run-section';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { type FirecrawlExecuteResponse } from 'src/front-components/types/firecrawl-execute-response.type';
import { type FirecrawlHealthResult } from 'src/types/firecrawl.types';

const EXECUTE_ROUTE = '/s/firecrawl/execute';

const INITIAL_FORM: FirecrawlRunForm = {
  action: 'scrape',
  url: '',
  mapSearch: '',
  mapLimit: '30',
  crawlLimit: '5',
  crawlDepth: '2',
  searchQuery: '',
  searchLimit: '5',
  onlyMainContent: true,
  scrapeSearchResults: false,
  saveToCrm: true,
};

const StyledContainer = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[8]};
  width: 100%;

  button svg {
    pointer-events: none;
  }
`;

const toPositiveNumber = (value: string, fallback: number) => {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const buildActionParams = (form: FirecrawlRunForm) => {
  switch (form.action) {
    case 'scrape':
      return {
        url: form.url.trim(),
        onlyMainContent: form.onlyMainContent,
        includeLinks: true,
        saveToCrm: form.saveToCrm,
      };
    case 'map':
      return {
        url: form.url.trim(),
        search: form.mapSearch.trim() || undefined,
        limit: toPositiveNumber(form.mapLimit, 30),
        saveToCrm: form.saveToCrm,
      };
    case 'crawl':
      return {
        url: form.url.trim(),
        limit: toPositiveNumber(form.crawlLimit, 5),
        maxDiscoveryDepth: toPositiveNumber(form.crawlDepth, 2),
        onlyMainContent: form.onlyMainContent,
        waitForCompletion: true,
        saveToCrm: form.saveToCrm,
      };
    case 'search':
      return {
        query: form.searchQuery.trim(),
        limit: toPositiveNumber(form.searchLimit, 5),
        scrapeContent: form.scrapeSearchResults,
        saveToCrm: form.saveToCrm,
      };
  }
};

export const FirecrawlWorkbench = () => {
  const [health, setHealth] = useState<FirecrawlHealthResult | null>(null);
  const [isCheckingHealth, setIsCheckingHealth] = useState(true);
  const [form, setForm] = useState<FirecrawlRunForm>(INITIAL_FORM);
  const [isRunning, setIsRunning] = useState(false);
  const [output, setOutput] = useState<FirecrawlExecuteResponse | null>(null);

  const checkHealth = useCallback(async () => {
    setIsCheckingHealth(true);

    try {
      setHealth(
        await new RestApiClient().post<FirecrawlHealthResult>(EXECUTE_ROUTE, {
          action: 'health',
        }),
      );
    } catch (error) {
      setHealth({
        success: false,
        baseUrl: '',
        livenessOk: false,
        readinessOk: false,
        latencyMs: 0,
        error: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    void checkHealth();
  }, [checkHealth]);

  const execute = async (action: string, params: Record<string, unknown>) => {
    setIsRunning(true);
    setOutput(null);

    try {
      const result = await new RestApiClient().post<FirecrawlExecuteResponse>(
        EXECUTE_ROUTE,
        { action, params },
      );

      setOutput(result);

      if (!result.success) {
        await enqueueSnackbar({
          message: result.message ?? 'Firecrawl could not finish this run.',
          variant: 'error',
        });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Firecrawl request failed.';

      setOutput({ success: false, error: message });
      await enqueueSnackbar({ message, variant: 'error' });
    } finally {
      setIsRunning(false);
    }
  };

  const handleFormChange = (patch: Partial<FirecrawlRunForm>) => {
    if (patch.action !== undefined && patch.action !== form.action) {
      setOutput(null);
    }

    setForm((previous) => ({ ...previous, ...patch }));
  };

  const handleScrapeUrl = (url: string) => {
    const nextForm: FirecrawlRunForm = { ...form, action: 'scrape', url };

    setForm(nextForm);
    void execute('scrape', buildActionParams(nextForm));
  };

  return (
    <FrontComponentThemeProvider>
      <StyledContainer>
        <FirecrawlConnectionSection
          health={health}
          isChecking={isCheckingHealth}
          onCheck={() => void checkHealth()}
        />
        <FirecrawlRunSection
          form={form}
          isRunning={isRunning}
          onChange={handleFormChange}
          onSubmit={() => void execute(form.action, buildActionParams(form))}
        />
        {output && (
          <FirecrawlResultSection
            output={output}
            isRunning={isRunning}
            onScrapeUrl={handleScrapeUrl}
            onRefreshCrawl={() =>
              void execute('crawl-status', {
                jobId: output.jobId,
                webScrapeId: output.webScrapeId,
              })
            }
          />
        )}
      </StyledContainer>
    </FrontComponentThemeProvider>
  );
};
