import { isNonEmptyArray } from '@sniptt/guards';
import { Section } from 'twenty-ui/components/layout';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledList,
  StyledRow,
  StyledStack,
} from 'src/front-components/components/company/section-styles';
import { type LighthouseAuditItem } from 'src/front-components/types/company-lighthouse.type';
import { splitInsights } from 'src/front-components/utils/score-display.util';

type LighthouseFindingsSectionProps = {
  audit: LighthouseAuditItem;
};

const CHECK_GROUPS = [
  { key: 'seo', label: 'SEO' },
  { key: 'accessibility', label: 'Accessibility' },
  { key: 'bestPractices', label: 'Best practices' },
] as const;

export const LighthouseFindingsSection = ({
  audit,
}: LighthouseFindingsSectionProps) => {
  const insights = splitInsights(audit.insights);
  const opportunities = audit.findings?.opportunities ?? [];
  const failedChecks = audit.findings?.failedChecks;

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
      {isNonEmptyArray(opportunities) && (
        <Section.Root>
          <Section.Header
            title="Top fixes"
            description="Changes Lighthouse expects to speed up the page the most."
          />
          <Card.Root fullWidth>
            {opportunities.map((opportunity, index) => (
              <Card.Content key={opportunity.id} divider={index > 0}>
                <StyledRow>
                  <Text size="sm">{opportunity.title}</Text>
                  {opportunity.displayValue && (
                    <Tag color="gray">{opportunity.displayValue}</Tag>
                  )}
                </StyledRow>
              </Card.Content>
            ))}
          </Card.Root>
        </Section.Root>
      )}
      {failedChecks &&
        CHECK_GROUPS.map(({ key, label }) =>
          isNonEmptyArray(failedChecks[key]) ? (
            <Section.Root key={key}>
              <Section.Header title={`${label} checks failing`} />
              <Card.Root fullWidth>
                <Card.Content>
                  <StyledStack>
                    {failedChecks[key].map((check) => (
                      <Text key={check.id} size="sm">
                        {check.title}
                      </Text>
                    ))}
                  </StyledStack>
                </Card.Content>
              </Card.Root>
            </Section.Root>
          ) : null,
        )}
    </>
  );
};
