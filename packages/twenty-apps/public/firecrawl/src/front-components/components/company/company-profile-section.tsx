import { isNonEmptyString, isNumber } from '@sniptt/guards';
import { type ReactNode } from 'react';
import { Section } from 'twenty-ui/components/layout';
import { DetailsRow } from 'twenty-ui/components/data-display';
import { IconRefresh, IconSparkles } from 'twenty-ui/icon';
import { Status, Tag } from 'twenty-ui/primitives/data-display';
import { Banner, Loader } from 'twenty-ui/primitives/feedback';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  BUSINESS_MODEL_OPTIONS,
  ENRICHMENT_STATUS_OPTIONS,
  PRICING_MODEL_OPTIONS,
} from 'src/constants/universal-identifiers';
import {
  StyledActions,
  StyledStack,
  StyledTagList,
} from 'src/front-components/components/company/company-section-styles';
import { type CompanyIntelligence } from 'src/front-components/types/company-intelligence.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getOptionDisplay } from 'src/front-components/utils/option-display.util';

type CompanyProfileSectionProps = {
  company: CompanyIntelligence;
  isBusy: boolean;
  onEnrich: () => void;
};

const splitList = (value: string | null | undefined): string[] =>
  isNonEmptyString(value)
    ? value
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
    : [];

const NUMBER_FORMAT = new Intl.NumberFormat('en');

const buildRows = (
  company: CompanyIntelligence,
): { label: string; value: ReactNode }[] => {
  const businessModel = getOptionDisplay(
    BUSINESS_MODEL_OPTIONS,
    company.firecrawlBusinessModel,
  );
  const pricingModel = getOptionDisplay(
    PRICING_MODEL_OPTIONS,
    company.firecrawlPricingModel,
  );
  const technologies = splitList(company.firecrawlTechnologies);
  const pricing = [
    pricingModel?.label,
    isNonEmptyString(company.firecrawlStartingPrice)
      ? `from ${company.firecrawlStartingPrice}`
      : null,
  ]
    .filter(isNonEmptyString)
    .join(', ');
  const contact = [
    ...splitList(company.firecrawlContactEmails),
    company.firecrawlContactPhone ?? '',
  ].filter(isNonEmptyString);

  const rows: { label: string; value: ReactNode | null }[] = [
    { label: 'Industry', value: company.firecrawlIndustry },
    {
      label: 'Business model',
      value: businessModel ? (
        <Tag color={businessModel.color}>{businessModel.label}</Tag>
      ) : null,
    },
    { label: 'Pricing', value: pricing || null },
    { label: 'Products', value: company.firecrawlProducts },
    { label: 'Customers', value: company.firecrawlTargetCustomers },
    {
      label: 'Founded',
      value: isNumber(company.firecrawlFoundedYear)
        ? String(company.firecrawlFoundedYear)
        : null,
    },
    {
      label: 'Employees',
      value: isNumber(company.firecrawlEmployeeCount)
        ? NUMBER_FORMAT.format(company.firecrawlEmployeeCount)
        : null,
    },
    { label: 'Headquarters', value: company.firecrawlHeadquarters },
    {
      label: 'Open roles',
      value: isNumber(company.firecrawlOpenRoles)
        ? String(company.firecrawlOpenRoles)
        : null,
    },
    { label: 'Contact', value: contact.length > 0 ? contact.join(', ') : null },
    {
      label: 'Tech stack',
      value:
        technologies.length > 0 ? (
          <StyledTagList>
            {technologies.map((technology) => (
              <Tag key={technology} color="gray">
                {technology}
              </Tag>
            ))}
          </StyledTagList>
        ) : null,
    },
  ];

  return rows.filter(
    (row): row is { label: string; value: ReactNode } =>
      row.value !== null && row.value !== undefined && row.value !== '',
  );
};

export const CompanyProfileSection = ({
  company,
  isBusy,
  onEnrich,
}: CompanyProfileSectionProps) => {
  const status = company.firecrawlEnrichmentStatus;
  const statusDisplay = getOptionDisplay(ENRICHMENT_STATUS_OPTIONS, status);
  const isInProgress = status === 'QUEUED' || status === 'RUNNING';
  const hasDomain = isNonEmptyString(company.domainName?.primaryLinkUrl);
  const hasProfile = isNonEmptyString(company.firecrawlLastScrapedAt);
  const rows = buildRows(company);

  const description = isInProgress
    ? status === 'QUEUED'
      ? 'Waiting for its turn. This page updates by itself.'
      : 'Reading the website. This takes about a minute.'
    : hasProfile
      ? `Updated ${formatRelativeDate(company.firecrawlLastScrapedAt)} from ${company.domainName?.primaryLinkUrl ?? 'the website'}.`
      : hasDomain
        ? 'Not enriched yet.'
        : 'Add a domain to this company to enrich it.';

  return (
    <Section.Root>
      <Section.Header
        title="Company profile"
        description={description}
        actions={
          <StyledActions>
            {isInProgress ? (
              <Loader />
            ) : (
              statusDisplay && (
                <Status
                  color={
                    statusDisplay.color === 'transparent'
                      ? 'gray'
                      : statusDisplay.color
                  }
                >
                  {statusDisplay.label}
                </Status>
              )
            )}
            <Button
              type="button"
              size="sm"
              variant={hasProfile ? 'outline' : 'solid'}
              color={hasProfile ? 'neutral' : 'accent'}
              startIcon={
                hasProfile ? (
                  <IconRefresh size={14} />
                ) : (
                  <IconSparkles size={14} />
                )
              }
              disabled={isBusy || isInProgress || !hasDomain}
              onClick={onEnrich}
            >
              {hasProfile ? 'Refresh' : 'Enrich'}
            </Button>
          </StyledActions>
        }
      />
      <StyledStack>
        {status === 'FAILED' &&
          isNonEmptyString(company.firecrawlEnrichmentError) && (
            <Banner status="error" variant="soft">
              {company.firecrawlEnrichmentError}
            </Banner>
          )}
        {isNonEmptyString(company.firecrawlSummary) && (
          <Text size="sm" color="primary">
            {company.firecrawlSummary}
          </Text>
        )}
        {rows.length > 0 && (
          <Card.Root fullWidth>
            <Card.Content>
              <StyledStack>
                {rows.map((row) => (
                  <DetailsRow
                    key={row.label}
                    label={row.label}
                    labelWidth="120px"
                  >
                    {typeof row.value === 'string' ? (
                      <Text size="sm">{row.value}</Text>
                    ) : (
                      row.value
                    )}
                  </DetailsRow>
                ))}
              </StyledStack>
            </Card.Content>
          </Card.Root>
        )}
      </StyledStack>
    </Section.Root>
  );
};
