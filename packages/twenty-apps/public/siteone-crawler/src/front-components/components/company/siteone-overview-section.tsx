import { isNonEmptyString } from '@sniptt/guards';
import { DetailsRow, MetricRow } from 'twenty-ui/components/data-display';
import { Section } from 'twenty-ui/components/layout';
import { IconRefresh, IconSitemap } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Banner, Loader } from 'twenty-ui/primitives/feedback';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledActions,
  StyledStack,
} from 'src/front-components/components/company/section-styles';
import {
  type CompanySiteOne,
  type SiteOneAuditItem,
} from 'src/front-components/types/company-siteone.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getScoreBand } from 'src/front-components/utils/score-display.util';

type SiteOneOverviewSectionProps = {
  company: CompanySiteOne;
  latestAudit: SiteOneAuditItem | null;
  isQueueing: boolean;
  onRunAudit: () => void;
};

const SCORE_ROWS = [
  { key: 'qualityScore', label: 'Overall quality' },
  { key: 'seoScore', label: 'SEO' },
  { key: 'performanceScore', label: 'Performance' },
  { key: 'securityScore', label: 'Security' },
  { key: 'accessibilityScore', label: 'Accessibility' },
  { key: 'bestPracticesScore', label: 'Best practices' },
] as const;

const STATUS_DISPLAY: Record<
  string,
  { label: string; color: 'gray' | 'blue' | 'green' | 'red' }
> = {
  QUEUED: { label: 'Queued', color: 'gray' },
  RUNNING: { label: 'Crawling', color: 'blue' },
  COMPLETED: { label: 'Completed', color: 'green' },
  FAILED: { label: 'Failed', color: 'red' },
};

const describe = (
  company: CompanySiteOne,
  latestAudit: SiteOneAuditItem | null,
) => {
  const status = company.siteoneStatus;

  if (status === 'QUEUED') {
    return 'Waiting for its turn. This page updates by itself.';
  }

  if (status === 'RUNNING') {
    return 'SiteOne is crawling the website. This usually takes a few minutes.';
  }

  if (latestAudit) {
    return `Crawled ${formatRelativeDate(latestAudit.completedAt)} · ${latestAudit.url ?? company.domainName?.primaryLinkUrl ?? ''}`;
  }

  return isNonEmptyString(company.domainName?.primaryLinkUrl)
    ? 'Not crawled yet.'
    : 'Add a domain to this company to crawl its website.';
};

const formatCount = (value: number | null | undefined) =>
  value === null || value === undefined ? '–' : `${value}`;

export const SiteOneOverviewSection = ({
  company,
  latestAudit,
  isQueueing,
  onRunAudit,
}: SiteOneOverviewSectionProps) => {
  const status = company.siteoneStatus ?? null;
  const isInProgress = status === 'QUEUED' || status === 'RUNNING';
  const hasDomain = isNonEmptyString(company.domainName?.primaryLinkUrl);
  const statusDisplay = status ? STATUS_DISPLAY[status] : undefined;

  return (
    <Section.Root>
      <Section.Header
        title="Website crawl"
        description={describe(company, latestAudit)}
        actions={
          <StyledActions>
            {isInProgress && <Loader />}
            {statusDisplay && status !== 'COMPLETED' && (
              <Status color={statusDisplay.color}>{statusDisplay.label}</Status>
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
                  <IconSitemap size={14} />
                )
              }
              disabled={isQueueing || isInProgress || !hasDomain}
              onClick={onRunAudit}
            >
              {latestAudit ? 'Crawl again' : 'Crawl website'}
            </Button>
          </StyledActions>
        }
      />
      <StyledStack>
        {status === 'FAILED' && isNonEmptyString(company.siteoneError) && (
          <Banner status="error" variant="soft">
            {company.siteoneError}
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
                      value={score === null ? '–' : score.toFixed(1)}
                      progress={score === null ? 0 : score * 10}
                      progressColor={band.cssColor}
                      progressValueText={`${label}: ${score ?? 'no score'} out of 10, ${band.label}`}
                    >
                      {label}
                    </MetricRow>
                  );
                })}
              </StyledStack>
            </Card.Content>
            <Card.Content divider>
              <StyledStack>
                <DetailsRow label="Pages crawled" labelWidth="160px">
                  <Text size="sm">{`${formatCount(latestAudit.pagesCrawled)} pages, ${formatCount(latestAudit.urlsCrawled)} URLs`}</Text>
                </DetailsRow>
                <DetailsRow label="Broken links" labelWidth="160px">
                  <Status
                    color={(latestAudit.brokenLinks ?? 0) > 0 ? 'red' : 'green'}
                  >
                    {formatCount(latestAudit.brokenLinks)}
                  </Status>
                </DetailsRow>
                <DetailsRow label="Server errors" labelWidth="160px">
                  <Status
                    color={
                      (latestAudit.serverErrors ?? 0) > 0 ? 'red' : 'green'
                    }
                  >
                    {formatCount(latestAudit.serverErrors)}
                  </Status>
                </DetailsRow>
                <DetailsRow label="Redirects" labelWidth="160px">
                  <Text size="sm">{formatCount(latestAudit.redirects)}</Text>
                </DetailsRow>
                <DetailsRow label="Avg response" labelWidth="160px">
                  <Text size="sm">
                    {latestAudit.averageResponseMs === null ||
                    latestAudit.averageResponseMs === undefined
                      ? '–'
                      : `${latestAudit.averageResponseMs} ms`}
                  </Text>
                </DetailsRow>
              </StyledStack>
            </Card.Content>
          </Card.Root>
        )}
      </StyledStack>
    </Section.Root>
  );
};
