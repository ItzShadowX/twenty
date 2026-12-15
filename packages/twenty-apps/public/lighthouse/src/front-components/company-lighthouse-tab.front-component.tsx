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
import { LighthouseFindingsSection } from 'src/front-components/components/company/lighthouse-findings-section';
import { LighthouseHistorySection } from 'src/front-components/components/company/lighthouse-history-section';
import { LighthouseOverviewSection } from 'src/front-components/components/company/lighthouse-overview-section';
import { LighthouseVitalsSection } from 'src/front-components/components/company/lighthouse-vitals-section';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import {
  type CompanyLighthouse,
  type LighthouseAuditItem,
} from 'src/front-components/types/company-lighthouse.type';
import { executeLighthouseAction } from 'src/front-components/utils/execute-lighthouse-action.util';
import { loadCompanyLighthouse } from 'src/front-components/utils/load-company-lighthouse.util';

const POLL_INTERVAL_MS = 5_000;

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

const CompanyLighthouseTab = () => {
  const companyId = useFrontComponentExecutionContext(
    (context) =>
      context.recordId ??
      (context.selectedRecordIds.length === 1
        ? context.selectedRecordIds[0]
        : null),
  );
  const [company, setCompany] = useState<CompanyLighthouse | null>(null);
  const [audits, setAudits] = useState<LighthouseAuditItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isQueueing, setIsQueueing] = useState(false);

  const loadData = useCallback(async () => {
    if (!isNonEmptyString(companyId)) {
      return;
    }

    try {
      const data = await loadCompanyLighthouse(companyId);

      setCompany(data.company);
      setAudits(data.audits);
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Could not load Lighthouse data.',
      );
    }
  }, [companyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isInProgress =
    company?.lighthouseStatus === 'QUEUED' ||
    company?.lighthouseStatus === 'RUNNING';

  // Audits run in background jobs that write to the company, so poll while one is pending.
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
      const result = await executeLighthouseAction<{
        success: boolean;
        message?: string;
      }>('queue-audits', { companyIds: [companyId] });

      if (!result.success) {
        await enqueueSnackbar({
          message: result.message ?? 'Could not queue the audit.',
          variant: 'error',
        });
      }
    } catch (error) {
      await enqueueSnackbar({
        message:
          error instanceof Error ? error.message : 'Could not queue the audit.',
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
          <Text color="tertiary">
            Open a company to see its Lighthouse audit.
          </Text>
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

  const latestAudit = audits[0] ?? null;

  return (
    <FrontComponentThemeProvider>
      <StyledPage>
        <LighthouseOverviewSection
          company={company}
          latestAudit={latestAudit}
          isQueueing={isQueueing}
          onRunAudit={() => void runAudit()}
        />
        {latestAudit && <LighthouseFindingsSection audit={latestAudit} />}
        {latestAudit && <LighthouseVitalsSection audit={latestAudit} />}
        <LighthouseHistorySection audits={audits} />
      </StyledPage>
    </FrontComponentThemeProvider>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.companyTabFrontComponent,
  name: 'company-lighthouse-tab',
  description:
    'Company record tab with Lighthouse scores, Core Web Vitals, top fixes, failing checks and outreach talking points.',
  component: CompanyLighthouseTab,
});
