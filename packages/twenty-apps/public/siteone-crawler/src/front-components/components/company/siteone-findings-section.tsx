import { isNonEmptyArray } from '@sniptt/guards';
import { Section } from 'twenty-ui/components/layout';
import { Status, Tag } from 'twenty-ui/primitives/data-display';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledList,
  StyledRow,
  StyledStack,
} from 'src/front-components/components/company/section-styles';
import { type SiteOneAuditItem } from 'src/front-components/types/company-siteone.type';
import { splitInsights } from 'src/front-components/utils/score-display.util';

type SiteOneFindingsSectionProps = {
  audit: SiteOneAuditItem;
};

const MAX_LISTED = 8;

const toPath = (url: string) => {
  try {
    const parsed = new URL(url);

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
};

export const SiteOneFindingsSection = ({
  audit,
}: SiteOneFindingsSectionProps) => {
  const insights = splitInsights(audit.insights);
  const findings = audit.findings;
  const fixes = findings?.fixes ?? [];
  const issues = findings?.issues ?? [];
  const brokenLinks = findings?.brokenLinks ?? [];
  const seoPages = findings?.seoPages ?? [];
  const slowPages = findings?.slowPages ?? [];
  const security = findings?.security ?? [];

  return (
    <>
      {isNonEmptyArray(insights) && (
        <Section.Root>
          <Section.Header
            title="Talking points"
            description="Plain-language findings to open a conversation with this company."
          />
          <Card.Root fullWidth>
            <Card.Content>
              <StyledList>
                {insights.map((insight) => (
                  <li key={insight}>
                    <Text size="sm">{insight}</Text>
                  </li>
                ))}
              </StyledList>
            </Card.Content>
          </Card.Root>
        </Section.Root>
      )}
      {isNonEmptyArray(fixes) && (
        <Section.Root>
          <Section.Header
            title="Top fixes"
            description="What costs the site the most points, biggest first."
          />
          <Card.Root fullWidth>
            {fixes.map((fix, index) => (
              <Card.Content
                key={`${fix.category}-${fix.reason}`}
                divider={index > 0}
              >
                <StyledStack>
                  <StyledRow>
                    <Text size="sm">{fix.reason}</Text>
                    <Tag color="gray">{fix.category}</Tag>
                  </StyledRow>
                  {fix.fix && (
                    <Text size="xs" color="tertiary">
                      {fix.fix}
                    </Text>
                  )}
                </StyledStack>
              </Card.Content>
            ))}
          </Card.Root>
        </Section.Root>
      )}
      {isNonEmptyArray(brokenLinks) && (
        <Section.Root>
          <Section.Header
            title="Broken links"
            description="Links on the site that lead to a missing page."
          />
          <Card.Root fullWidth>
            {brokenLinks.slice(0, MAX_LISTED).map((link, index) => (
              <Card.Content key={link.url} divider={index > 0}>
                <StyledRow>
                  <Text size="sm">{toPath(link.url)}</Text>
                  <Text size="xs" color="tertiary">
                    {link.foundOn
                      ? `linked from ${link.foundOn}`
                      : `${link.statusCode ?? 404}`}
                  </Text>
                </StyledRow>
              </Card.Content>
            ))}
          </Card.Root>
        </Section.Root>
      )}
      {isNonEmptyArray(seoPages) && (
        <Section.Root>
          <Section.Header
            title="On-page SEO gaps"
            description="Indexable pages missing basics Google relies on."
          />
          <Card.Root fullWidth>
            {seoPages.slice(0, MAX_LISTED).map((page, index) => (
              <Card.Content key={page.path} divider={index > 0}>
                <StyledRow>
                  <Text size="sm">{page.path}</Text>
                  <Text size="xs" color="tertiary">
                    {page.problems.join(', ')}
                  </Text>
                </StyledRow>
              </Card.Content>
            ))}
          </Card.Root>
        </Section.Root>
      )}
      {isNonEmptyArray(slowPages) && (
        <Section.Root>
          <Section.Header
            title="Slow pages"
            description="URLs that took over a second to respond."
          />
          <Card.Root fullWidth>
            {slowPages.map((page, index) => (
              <Card.Content key={page.url} divider={index > 0}>
                <StyledRow>
                  <Text size="sm">{toPath(page.url)}</Text>
                  <Status color="orange">{`${page.seconds} s`}</Status>
                </StyledRow>
              </Card.Content>
            ))}
          </Card.Root>
        </Section.Root>
      )}
      {(isNonEmptyArray(issues) || isNonEmptyArray(security)) && (
        <Section.Root>
          <Section.Header
            title="Crawler warnings"
            description="Issues SiteOne flagged across the whole site."
          />
          <Card.Root fullWidth>
            {issues.map((issue, index) => (
              <Card.Content
                key={`${issue.code}-${issue.text}`}
                divider={index > 0}
              >
                <StyledRow>
                  <Text size="sm">{issue.text}</Text>
                  <Status
                    color={issue.severity === 'CRITICAL' ? 'red' : 'orange'}
                  >
                    {issue.severity === 'CRITICAL' ? 'Critical' : 'Warning'}
                  </Status>
                </StyledRow>
              </Card.Content>
            ))}
            {security.map((finding, index) => (
              <Card.Content
                key={finding.header}
                divider={index > 0 || issues.length > 0}
              >
                <StyledStack>
                  <StyledRow>
                    <Text size="sm">{finding.header}</Text>
                    <Status
                      color={finding.severity === 'critical' ? 'red' : 'orange'}
                    >
                      Security header
                    </Status>
                  </StyledRow>
                  <Text size="xs" color="tertiary">
                    {finding.recommendation}
                  </Text>
                </StyledStack>
              </Card.Content>
            ))}
          </Card.Root>
        </Section.Root>
      )}
    </>
  );
};
