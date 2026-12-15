import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { isNonEmptyString } from '@sniptt/guards';
import { useCallback, useEffect, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import {
  enqueueSnackbar,
  useFrontComponentExecutionContext,
} from 'twenty-sdk/front-component';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { SiteOneFindingsSection } from 'src/front-components/components/company/siteone-findings-section';
import { SiteOneHistorySection } from 'src/front-components/components/company/siteone-history-section';
import { SiteOneOverviewSection } from 'src/front-components/components/company/siteone-overview-section';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import {
  type CompanySiteOne,
  type SiteOneAuditItem,
} from 'src/front-components/types/company-siteone.type';
import { executeSiteOneAction } from 'src/front-components/utils/execute-siteone-action.util';
import { loadCompanySiteOne } from 'src/front-components/utils/load-company-siteone.util';

const POLL_INTERVAL_MS = 10_000;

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

const CompanySiteOneTab = () => {
  const companyId = useFrontComponentExecutionContext(
    (context) =>
      context.recordId ??
      (context.selectedRecordIds.length === 1
        ? context.selectedRecordIds[0]
        : null),
  );
  const [company, setCompany] = useState<CompanySiteOne | null>(null);
  const [audits, setAudits] = useState<SiteOneAuditItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isQueueing, setIsQueueing] = useState(false);

  const loadData = useCallback(async () => {
    if (!isNonEmptyString(companyId)) {
      return;
    }

    try {
      const data = await loadCompanySiteOne(companyId);

      setCompany(data.company);
      setAudits(data.audits);
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'Could not load SiteOne data.',
      );
    }
  }, [companyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isInProgress =
    company?.siteoneStatus === 'QUEUED' || company?.siteoneStatus === 'RUNNING';

  // Crawls run in background jobs that write to the company, so poll while one is pending.
  useEffect(() => {
    if (!isInProgress) {
      return;
    }

    const timeout = setTimeout(() => void loadData(), POLL_INTERVAL_MS);

    return () => clearTimeout(timeout);
  }, [company, isInProgress, loadData]);

  const runAudit = async () => {
    if (!isNonEmptyString(companyId) || isQueueing) {
      return;
    }

    setIsQueueing(true);

    try {
      const result = await executeSiteOneAction<{
        success: boolean;
        message?: string;
      }>('queue-audits', { companyIds: [companyId] });

      if (!result.success) {
        await enqueueSnackbar({
          message: result.message ?? 'Could not queue the crawl.',
          variant: 'error',
        });
      }
    } catch (error) {
      await enqueueSnackbar({
        message:
          error instanceof Error ? error.message : 'Could not queue the crawl.',
        variant: 'error',
      });
    } finally {
      setIsQueueing(false);
      await loadData();
    }
  };

  if (!isNonEmptyString(companyId)) {
    return (
      <FrontComponentThemeProvider>
        <StyledCentered>
          <Text color="tertiary">Open a company to see its SiteOne crawl.</Text>
        </StyledCentered>
      </FrontComponentThemeProvider>
    );
  }

  if (!company) {
    return (
      <FrontComponentThemeProvider>
        <StyledCentered>
          {loadError ? <Text color="tertiary">{loadError}</Text> : <Loader />}
        </StyledCentered>
      </FrontComponentThemeProvider>
    );
  }

  const latestAudit =
    audits.find((audit) => audit.status === 'COMPLETED') ?? null;

  return (
    <FrontComponentThemeProvider>
      <StyledPage>
        <SiteOneOverviewSection
          company={company}
          latestAudit={latestAudit}
          isQueueing={isQueueing}
          onRunAudit={() => void runAudit()}
        />
        {latestAudit && <SiteOneFindingsSection audit={latestAudit} />}
        <SiteOneHistorySection audits={audits} />
      </StyledPage>
    </FrontComponentThemeProvider>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.companyTabFrontComponent,
  name: 'company-siteone-tab',
  description:
    'Company record tab with SiteOne quality scores, broken links, SEO gaps, top fixes and outreach talking points.',
  component: CompanySiteOneTab,
});
