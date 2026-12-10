import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { isNonEmptyString } from '@sniptt/guards';
import { useCallback, useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { useFrontComponentExecutionContext } from 'twenty-sdk/front-component';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { CompanyActivitySection } from 'src/front-components/components/company/company-activity-section';
import { CompanyMonitoringSection } from 'src/front-components/components/company/company-monitoring-section';
import { CompanyProfileSection } from 'src/front-components/components/company/company-profile-section';
import { CompanyProspectingSection } from 'src/front-components/components/company/company-prospecting-section';
import { CompanySignalsSection } from 'src/front-components/components/company/company-signals-section';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { useFirecrawlAction } from 'src/front-components/hooks/use-firecrawl-action';
import { type CompanyCandidateItem } from 'src/front-components/types/company-intelligence.type';
import {
  type CompanyIntelligenceData,
  loadCompanyIntelligence,
} from 'src/front-components/utils/load-company-intelligence.util';

const POLL_INTERVAL_MS = 6_000;
const BACKGROUND_REFRESH_WINDOW_MS = 3 * 60 * 1000;

const StyledPage = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[8]};
  padding: ${() => themeCssVariables.spacing[6]};
  width: 100%;

  button svg {
    pointer-events: none;
  }
`;

const StyledCentered = styled.div`
  align-items: center;
  display: flex;
  justify-content: center;
  padding: ${() => themeCssVariables.spacing[8]};
`;

const CompanyFirecrawlTab = () => {
  const companyId = useFrontComponentExecutionContext(
    (context) =>
      context.recordId ??
      (context.selectedRecordIds.length === 1
        ? context.selectedRecordIds[0]
        : null),
  );
  const [data, setData] = useState<CompanyIntelligenceData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [similarCompanies, setSimilarCompanies] = useState<
    CompanyCandidateItem[] | null
  >(null);
  const [refreshUntil, setRefreshUntil] = useState(0);

  const loadData = useCallback(async () => {
    if (!isNonEmptyString(companyId)) {
      return;
    }

    try {
      setData(await loadCompanyIntelligence(companyId));
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Could not load Firecrawl data.',
      );
    }
  }, [companyId]);

  const { runningAction, isRunning, runAction } = useFirecrawlAction(loadData);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const enrichmentStatus = data?.company?.firecrawlEnrichmentStatus;
  const isEnriching =
    enrichmentStatus === 'QUEUED' || enrichmentStatus === 'RUNNING';

  // Background jobs write to the CRM, so poll while one is likely still running.
  useEffect(() => {
    if (!isEnriching && Date.now() > refreshUntil) {
      return;
    }

    const timeout = setTimeout(() => void loadData(), POLL_INTERVAL_MS);

    return () => clearTimeout(timeout);
  }, [data, isEnriching, refreshUntil, loadData]);

  const refreshInBackground = () =>
    setRefreshUntil(Date.now() + BACKGROUND_REFRESH_WINDOW_MS);

  if (!isNonEmptyString(companyId)) {
    return (
      <FrontComponentThemeProvider>
        <StyledCentered>
          <Text color="tertiary">Open a company to use Firecrawl.</Text>
        </StyledCentered>
      </FrontComponentThemeProvider>
    );
  }

  const company = data?.company;

  if (!company) {
    return (
      <FrontComponentThemeProvider>
        <StyledCentered>
          {loadError ? <Text color="tertiary">{loadError}</Text> : <Loader />}
        </StyledCentered>
      </FrontComponentThemeProvider>
    );
  }

  const hasDomain = isNonEmptyString(company.domainName?.primaryLinkUrl);

  return (
    <FrontComponentThemeProvider>
      <StyledPage>
        <CompanyProfileSection
          company={company}
          isBusy={isRunning}
          onEnrich={() =>
            void runAction(
              'enqueue-enrich',
              { companyIds: [companyId] },
              { silent: true },
            )
          }
        />
        <CompanySignalsSection
          signals={data.signals}
          isBusy={isRunning}
          onScanNews={() => void runAction('scan-news', { companyId })}
        />
        <CompanyMonitoringSection
          trackedPages={data.trackedPages}
          hasDomain={hasDomain}
          isBusy={isRunning}
          onWatch={(watch) =>
            void runAction('watch', { companyId, watch }).then((result) => {
              if (result?.success && watch) {
                refreshInBackground();
              }
            })
          }
          onCheckNow={() =>
            void runAction('check-pages', { companyId }).then((result) => {
              if (result?.success) {
                refreshInBackground();
              }
            })
          }
          onTrackUrl={async (url) => {
            const result = await runAction('track-page', { companyId, url });

            if (result?.success) {
              refreshInBackground();
            }

            return result?.success === true;
          }}
          onSetPageActive={(trackedPageId, isActive) =>
            void runAction(
              'set-page-active',
              { trackedPageId, isActive },
              { silent: true },
            )
          }
        />
        <CompanyProspectingSection
          hasDomain={hasDomain}
          isBusy={isRunning}
          runningAction={runningAction}
          similarCompanies={similarCompanies}
          onFindPeople={() => void runAction('find-people', { companyId })}
          onFindSimilar={() =>
            void runAction<{
              success: boolean;
              message?: string;
              candidates?: CompanyCandidateItem[];
            }>(
              'find-companies',
              { similarToCompanyId: companyId, limit: 10 },
              { silent: true },
            ).then((result) => {
              if (result?.success) {
                setSimilarCompanies(result.candidates ?? []);
              }
            })
          }
          onAddCompanies={async (candidates) => {
            const result = await runAction('create-prospects', {
              query: `Similar to ${company.name ?? 'this company'}`,
              candidates,
            });

            if (result?.success) {
              setSimilarCompanies(null);
            }
          }}
        />
        <CompanyActivitySection scrapes={data.scrapes} />
      </StyledPage>
    </FrontComponentThemeProvider>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.companyTabFrontComponent,
  name: 'company-firecrawl-tab',
  description:
    'Company record tab showing the Firecrawl profile, website monitoring, signals, people discovery and lookalike companies.',
  component: CompanyFirecrawlTab,
});
