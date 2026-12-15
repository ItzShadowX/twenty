import { Section } from 'twenty-ui/components/layout';
import { Status, Tag } from 'twenty-ui/primitives/data-display';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledActions,
  StyledRow,
} from 'src/front-components/components/company/section-styles';
import { type SiteOneAuditItem } from 'src/front-components/types/company-siteone.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getScoreBand } from 'src/front-components/utils/score-display.util';

type SiteOneHistorySectionProps = {
  audits: SiteOneAuditItem[];
};

const SCORE_KEYS = [
  ['qualityScore', 'Quality'],
  ['seoScore', 'SEO'],
  ['securityScore', 'Security'],
] as const;

export const SiteOneHistorySection = ({
  audits,
}: SiteOneHistorySectionProps) => {
  if (audits.length < 2) {
    return null;
  }

  return (
    <Section.Root>
      <Section.Header
        title="History"
        description="Earlier crawls of this website."
      />
      <Card.Root fullWidth>
        {audits.map((audit, index) => (
          <Card.Content key={audit.id} divider={index > 0}>
            <StyledRow>
              <Text size="sm" color="secondary">
                {formatRelativeDate(audit.completedAt ?? audit.startedAt)}
              </Text>
              <StyledActions>
                {audit.status === 'COMPLETED' ? (
                  <>
                    {SCORE_KEYS.map(([key, label]) => (
                      <Tag key={key} color={getScoreBand(audit[key]).color}>
                        {`${label} ${audit[key] ?? '–'}`}
                      </Tag>
                    ))}
                    <Tag color={(audit.brokenLinks ?? 0) > 0 ? 'red' : 'gray'}>
                      {`${audit.brokenLinks ?? 0} broken`}
                    </Tag>
                  </>
                ) : (
                  <Status color={audit.status === 'FAILED' ? 'red' : 'blue'}>
                    {audit.status === 'FAILED' ? 'Failed' : 'Crawling'}
                  </Status>
                )}
              </StyledActions>
            </StyledRow>
          </Card.Content>
        ))}
      </Card.Root>
    </Section.Root>
  );
};
