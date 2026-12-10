import styled from '@emotion/styled';
import { isNonEmptyArray } from '@sniptt/guards';
import { Section } from 'twenty-ui/components/layout';
import { InlineBanner } from 'twenty-ui/components/feedback';
import { IconLink } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { ListItem } from 'twenty-ui/primitives/navigation';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { type FirecrawlExecuteResponse } from 'src/front-components/types/firecrawl-execute-response.type';

const MAX_LISTED_LINKS = 50;

const StyledMarkdown = styled.pre`
  box-sizing: border-box;
  color: ${() => themeCssVariables.font.color.primary};
  font-family: ${() => themeCssVariables.code.font.family};
  font-size: ${() => themeCssVariables.font.size.sm};
  line-height: ${() => themeCssVariables.text.lineHeight.lg};
  margin: 0;
  max-height: 360px;
  overflow: auto;
  padding: ${() => themeCssVariables.spacing[4]};
  white-space: pre-wrap;
  word-break: break-word;
`;

const StyledList = styled.div`
  max-height: 320px;
  overflow: auto;
  padding: ${() => themeCssVariables.spacing[1]};
`;

const StyledActions = styled.div`
  display: flex;
`;

type ResultRow = { url: string; title?: string; description?: string };

type FirecrawlResultSectionProps = {
  output: FirecrawlExecuteResponse;
  isRunning: boolean;
  onScrapeUrl: (url: string) => void;
  onRefreshCrawl: () => void;
};

const ResultList = ({
  label,
  rows,
  isRunning,
  onScrapeUrl,
}: {
  label: string;
  rows: ResultRow[];
  isRunning: boolean;
  onScrapeUrl: (url: string) => void;
}) => (
  <StyledSettingsSectionStack>
    <Text size="xs" weight="semibold" color="tertiary">
      {label}
    </Text>
    <Card.Root fullWidth>
      <StyledList>
        {rows.map((row) => (
          <ListItem
            key={row.url}
            startIcon={<IconLink />}
            description={row.title ? row.url : row.description}
            descriptionPlacement="below"
            render={<a href={row.url} target="_blank" rel="noopener noreferrer" />}
            actions={
              <Button
                size="sm"
                disabled={isRunning}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  onScrapeUrl(row.url);
                }}
              >
                Scrape
              </Button>
            }
          >
            {row.title || row.url}
          </ListItem>
        ))}
      </StyledList>
    </Card.Root>
  </StyledSettingsSectionStack>
);

export const FirecrawlResultSection = ({
  output,
  isRunning,
  onScrapeUrl,
  onRefreshCrawl,
}: FirecrawlResultSectionProps) => {
  const links: ResultRow[] = (output.links ?? [])
    .map((link) => (typeof link === 'string' ? { url: link } : link))
    .slice(0, MAX_LISTED_LINKS);
  const isCrawlPending =
    Boolean(output.jobId) &&
    Boolean(output.crawlStatus) &&
    output.crawlStatus !== 'completed';

  return (
    <Section.Root>
      <Section.Header
        title={output.title ?? (output.success ? 'Result' : 'Run failed')}
        description={output.summary}
        actions={
          output.webScrapeId ? (
            <Status color="green" weight="medium">
              Saved to Web Scrapes
            </Status>
          ) : undefined
        }
      />
      <StyledSettingsSectionStack>
        {output.error && (
          <InlineBanner layout="compact" status="error">
            {output.error}
          </InlineBanner>
        )}

        {output.markdown && (
          <Card.Root fullWidth>
            <StyledMarkdown>{output.markdown}</StyledMarkdown>
          </Card.Root>
        )}

        {isNonEmptyArray(output.results) && (
          <ResultList
            label="Results"
            rows={output.results}
            isRunning={isRunning}
            onScrapeUrl={onScrapeUrl}
          />
        )}

        {isNonEmptyArray(links) && (
          <ResultList
            label={`Links · ${output.links?.length ?? links.length}`}
            rows={links}
            isRunning={isRunning}
            onScrapeUrl={onScrapeUrl}
          />
        )}

        {isCrawlPending && (
          <StyledActions>
            <Button disabled={isRunning} onClick={onRefreshCrawl}>
              Refresh crawl status
            </Button>
          </StyledActions>
        )}
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};
