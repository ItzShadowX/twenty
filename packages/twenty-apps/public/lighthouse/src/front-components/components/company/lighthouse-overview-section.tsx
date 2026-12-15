import { isNonEmptyString } from '@sniptt/guards';
import { Section } from 'twenty-ui/components/layout';
import { MetricRow } from 'twenty-ui/components/data-display';
import { IconGauge, IconRefresh } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Banner, Loader } from 'twenty-ui/primitives/feedback';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';

import {
  StyledActions,
  StyledStack,
} from 'src/front-components/components/company/section-styles';
import {
  type CompanyLighthouse,
  type LighthouseAuditItem,
} from 'src/front-components/types/company-lighthouse.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getScoreBand } from 'src/front-components/utils/score-display.util';

type LighthouseOverviewSectionProps = {
  company: CompanyLighthouse;
  latestAudit: LighthouseAuditItem | null;
  isQueueing: boolean;
  onRunAudit: () => void;
};

const SCORE_ROWS = [
  { key: 'performanceScore', label: 'Performance' },
  { key: 'accessibilityScore', label: 'Accessibility' },
  { key: 'bestPracticesScore', label: 'Best practices' },
  { key: 'seoScore', label: 'SEO' },
] as const;

const STATUS_DISPLAY: Record<
  string,
  { label: string; color: 'gray' | 'blue' | 'green' | 'red' }
> = {
  QUEUED: { label: 'Queued', color: 'gray' },
  RUNNING: { label: 'Running', color: 'blue' },
  COMPLETED: { label: 'Completed', color: 'green' },
  FAILED: { label: 'Failed', color: 'red' },
};

const describe = (
  company: CompanyLighthouse,
  latestAudit: LighthouseAuditItem | null,
) => {
  const status = company.lighthouseStatus;
  const hasDomain = isNonEmptyString(company.domainName?.primaryLinkUrl);

  if (status === 'QUEUED') {
    return 'Waiting for its turn. This page updates by itself.';
  }

  if (status === 'RUNNING') {
    return 'Lighthouse is loading the website. This takes up to a minute.';
  }

  if (latestAudit) {
    const device = latestAudit.strategy === 'DESKTOP' ? 'desktop' : 'mobile';

    return `Audited ${formatRelativeDate(latestAudit.auditedAt)} on ${device} · ${latestAudit.url ?? company.domainName?.primaryLinkUrl ?? ''}`;
  }

  return hasDomain
    ? 'Not audited yet.'
    : 'Add a domain to this company to audit its website.';
};

export const LighthouseOverviewSection = ({
  company,
  latestAudit,
  isQueueing,
  onRunAudit,
}: LighthouseOverviewSectionProps) => {
  const status = company.lighthouseStatus ?? null;
  const isInProgress = status === 'QUEUED' || status === 'RUNNING';
  const hasDomain = isNonEmptyString(company.domainName?.primaryLinkUrl);
  const statusDisplay = status ? STATUS_DISPLAY[status] : undefined;

  return (
    <Section.Root>
      <Section.Header
        title="Website audit"
        description={describe(company, latestAudit)}
        actions={
          <StyledActions>
            {isInProgress ? (
              <Loader />
            ) : (
              statusDisplay &&
              status !== 'COMPLETED' && (
                <Status color={statusDisplay.color}>
                  {statusDisplay.label}
                </Status>
              )
            )}
            <Button
              type="button"
              size="sm"
              variant={latestAudit ? 'outline' : 'solid'}
              color={latestAudit ? 'neutral' : 'accent'}
              startIcon={
                latestAudit ? (
                  <IconRefresh size={14} />
                ) : (
                  <IconGauge size={14} />
                )
              }
              disabled={isQueueing || isInProgress || !hasDomain}
              onClick={onRunAudit}
            >
              {latestAudit ? 'Run again' : 'Run audit'}
            </Button>
          </StyledActions>
        }
      />
      <StyledStack>
        {status === 'FAILED' && isNonEmptyString(company.lighthouseError) && (
          <Banner status="error" variant="soft">
            {company.lighthouseError}
          </Banner>
        )}
        {latestAudit && (
          <Card.Root fullWidth>
            <Card.Content>
              <StyledStack>
                {SCORE_ROWS.map(({ key, label }) => {
                  const score = latestAudit[key] ?? null;
                  const band = getScoreBand(score);

                  return (
                    <MetricRow
                      key={key}
                      value={score === null ? '–' : `${score}`}
                      progress={score ?? 0}
                      progressColor={band.cssColor}
                      progressValueText={`${label}: ${score ?? 'no score'} out of 100, ${band.label}`}
                    >
                      {label}
                    </MetricRow>
                  );
                })}
              </StyledStack>
            </Card.Content>
          </Card.Root>
        )}
      </StyledStack>
    </Section.Root>
  );
};
