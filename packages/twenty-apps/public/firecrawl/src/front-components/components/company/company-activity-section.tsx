import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { Section } from 'twenty-ui/components/layout';
import { IconChevronDown, IconChevronRight } from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledListItem,
  StyledListItemHeader,
  StyledListItemTitle,
} from 'src/front-components/components/company/company-section-styles';
import { type WebScrapeItem } from 'src/front-components/types/company-intelligence.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';

type CompanyActivitySectionProps = {
  scrapes: WebScrapeItem[];
};

const STATUS_COLORS = {
  COMPLETED: 'green',
  FAILED: 'red',
  RUNNING: 'blue',
} as const;

export const CompanyActivitySection = ({
  scrapes,
}: CompanyActivitySectionProps) => {
  const [isOpen, setIsOpen] = useState(false);

  if (scrapes.length === 0) {
    return null;
  }

  return (
    <Section.Root>
      <Section.Header
        title="Activity"
        description="Recent Firecrawl runs for this company."
        actions={
          <Button
            type="button"
            size="sm"
            variant="ghost"
            startIcon={
              isOpen ? (
                <IconChevronDown size={14} />
              ) : (
                <IconChevronRight size={14} />
              )
            }
            onClick={() => setIsOpen((current) => !current)}
          >
            {isOpen ? 'Hide' : `Show ${scrapes.length}`}
          </Button>
        }
      />
      {isOpen && (
        <Card.Root fullWidth>
          {scrapes.map((scrape, index) => (
            <Card.Content key={scrape.id} divider={index > 0}>
              <StyledListItem>
                <StyledListItemHeader>
                  <StyledListItemTitle>
                    <Tag color="gray">{scrape.operation ?? 'SCRAPE'}</Tag>
                    <Text size="sm">
                      {scrape.name ?? scrape.url ?? 'Web scrape'}
                    </Text>
                  </StyledListItemTitle>
                  <StyledListItemTitle>
                    {isNonEmptyString(scrape.status) &&
                      scrape.status !== 'COMPLETED' && (
                        <Tag
                          color={
                            STATUS_COLORS[
                              scrape.status as keyof typeof STATUS_COLORS
                            ] ?? 'gray'
                          }
                        >
                          {scrape.status}
                        </Tag>
                      )}
                    <Text size="xs" color="tertiary">
                      {formatRelativeDate(scrape.scrapedAt)}
                    </Text>
                  </StyledListItemTitle>
                </StyledListItemHeader>
                {isNonEmptyString(scrape.summary) && (
                  <Text size="xs" color="tertiary" lineClamp={2}>
                    {scrape.summary}
                  </Text>
                )}
              </StyledListItem>
            </Card.Content>
          ))}
        </Card.Root>
      )}
    </Section.Root>
  );
};
