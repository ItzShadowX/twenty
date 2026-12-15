import { Section } from 'twenty-ui/components/layout';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledActions,
  StyledRow,
} from 'src/front-components/components/company/section-styles';
import { type LighthouseAuditItem } from 'src/front-components/types/company-lighthouse.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getScoreBand } from 'src/front-components/utils/score-display.util';

type LighthouseHistorySectionProps = {
  audits: LighthouseAuditItem[];
};

const SCORE_KEYS = [
  ['performanceScore', 'Perf'],
  ['accessibilityScore', 'A11y'],
  ['bestPracticesScore', 'BP'],
  ['seoScore', 'SEO'],
] as const;

export const LighthouseHistorySection = ({
  audits,
}: LighthouseHistorySectionProps) => {
  if (audits.length < 2) {
    return null;
  }

  return (
    <Section.Root>
      <Section.Header
        title="History"
        description="Earlier audits of this website."
      />
      <Card.Root fullWidth>
        {audits.map((audit, index) => (
          <Card.Content key={audit.id} divider={index > 0}>
            <StyledRow>
              <Text size="sm" color="secondary">
                {`${formatRelativeDate(audit.auditedAt)} · ${audit.strategy === 'DESKTOP' ? 'Desktop' : 'Mobile'}`}
              </Text>
              <StyledActions>
                {SCORE_KEYS.map(([key, label]) => (
                  <Tag key={key} color={getScoreBand(audit[key]).color}>
                    {`${label} ${audit[key] ?? '–'}`}
                  </Tag>
                ))}
              </StyledActions>
            </StyledRow>
          </Card.Content>
        ))}
      </Card.Root>
    </Section.Root>
  );
};
