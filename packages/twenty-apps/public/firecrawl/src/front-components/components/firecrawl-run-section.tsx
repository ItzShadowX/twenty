import styled from '@emotion/styled';
import { useId } from 'react';
import { isDefined } from 'twenty-sdk/utils';
import { Section } from 'twenty-ui/components/layout';
import { IconDatabase, IconFileText } from 'twenty-ui/icon';
import { Button, Field, Input, Select } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { SettingsOptionCardContentSwitch } from 'src/front-components/components/settings-option-card-content-switch';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { type FirecrawlWorkbenchAction } from 'src/front-components/types/firecrawl-execute-response.type';

export type FirecrawlRunForm = {
  action: FirecrawlWorkbenchAction;
  url: string;
  mapSearch: string;
  mapLimit: string;
  crawlLimit: string;
  crawlDepth: string;
  searchQuery: string;
  searchLimit: string;
  onlyMainContent: boolean;
  scrapeSearchResults: boolean;
  saveToCrm: boolean;
};

const ACTION_OPTIONS: { value: FirecrawlWorkbenchAction; label: string }[] = [
  { value: 'scrape', label: 'Scrape a page' },
  { value: 'map', label: 'Map a site' },
  { value: 'crawl', label: 'Crawl a site' },
  { value: 'search', label: 'Search the web' },
];

const SUBMIT_LABEL_BY_ACTION: Record<FirecrawlWorkbenchAction, string> = {
  scrape: 'Scrape',
  map: 'Map site',
  crawl: 'Crawl',
  search: 'Search',
};

const URL_LABEL_BY_ACTION: Record<FirecrawlWorkbenchAction, string> = {
  scrape: 'Page URL',
  map: 'Site URL',
  crawl: 'Start URL',
  search: 'Query',
};

const StyledFieldRow = styled.div`
  display: grid;
  gap: ${() => themeCssVariables.spacing[4]};
  grid-template-columns: repeat(2, minmax(0, 1fr));
`;

const StyledActions = styled.div`
  display: flex;
`;

type FirecrawlRunSectionProps = {
  form: FirecrawlRunForm;
  isRunning: boolean;
  onChange: (patch: Partial<FirecrawlRunForm>) => void;
  onSubmit: () => void;
};

export const isFirecrawlRunFormReady = (form: FirecrawlRunForm) =>
  (form.action === 'search' ? form.searchQuery : form.url).trim().length > 0;

export const FirecrawlRunSection = ({
  form,
  isRunning,
  onChange,
  onSubmit,
}: FirecrawlRunSectionProps) => {
  const actionLabelId = useId();
  const isSearch = form.action === 'search';
  const usesMainContent = form.action === 'scrape' || form.action === 'crawl';

  return (
    <Section.Root>
      <Section.Header
        title="Run Firecrawl"
        description="Scrape, map, crawl or search the web, and keep the results as Web Scrapes."
      />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <StyledSettingsSectionStack>
          <Field.Root>
            <Field.Label id={actionLabelId}>Action</Field.Label>
            <Select.Root<string>
              items={ACTION_OPTIONS}
              value={form.action}
              onValueChange={(value, details) => {
                if (details.reason === 'item-press' && isDefined(value)) {
                  onChange({ action: value as FirecrawlWorkbenchAction });
                }
              }}
            >
              <Select.Trigger aria-labelledby={actionLabelId}>
                <Select.Value />
                <Select.Icon />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner
                  align="start"
                  sideOffset={4}
                  alignItemWithTrigger={false}
                >
                  <Select.Popup aria-labelledby={actionLabelId}>
                    {ACTION_OPTIONS.map((option) => (
                      <Select.Item key={option.value} value={option.value}>
                        <Select.ItemText>{option.label}</Select.ItemText>
                        <Select.ItemIndicator />
                      </Select.Item>
                    ))}
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>

          <Field.Root>
            <Field.Label>{URL_LABEL_BY_ACTION[form.action]}</Field.Label>
            {isSearch ? (
              <Input
                autoComplete="off"
                placeholder="Open source CRM pricing"
                value={form.searchQuery}
                onValueChange={(searchQuery) => onChange({ searchQuery })}
              />
            ) : (
              <Input
                type="url"
                autoComplete="off"
                placeholder="https://acme.com"
                value={form.url}
                onValueChange={(url) => onChange({ url })}
              />
            )}
          </Field.Root>

          {form.action === 'map' && (
            <StyledFieldRow>
              <Field.Root>
                <Field.Label>Keyword filter</Field.Label>
                <Input
                  autoComplete="off"
                  placeholder="pricing"
                  value={form.mapSearch}
                  onValueChange={(mapSearch) => onChange({ mapSearch })}
                />
              </Field.Root>
              <Field.Root>
                <Field.Label>Max URLs</Field.Label>
                <Input
                  type="number"
                  min={1}
                  value={form.mapLimit}
                  onValueChange={(mapLimit) => onChange({ mapLimit })}
                />
              </Field.Root>
            </StyledFieldRow>
          )}

          {form.action === 'crawl' && (
            <StyledFieldRow>
              <Field.Root>
                <Field.Label>Max pages</Field.Label>
                <Input
                  type="number"
                  min={1}
                  value={form.crawlLimit}
                  onValueChange={(crawlLimit) => onChange({ crawlLimit })}
                />
              </Field.Root>
              <Field.Root>
                <Field.Label>Max depth</Field.Label>
                <Input
                  type="number"
                  min={1}
                  value={form.crawlDepth}
                  onValueChange={(crawlDepth) => onChange({ crawlDepth })}
                />
              </Field.Root>
            </StyledFieldRow>
          )}

          {isSearch && (
            <Field.Root>
              <Field.Label>Max results</Field.Label>
              <Input
                type="number"
                min={1}
                value={form.searchLimit}
                onValueChange={(searchLimit) => onChange({ searchLimit })}
              />
            </Field.Root>
          )}

          <Card.Root fullWidth>
            {usesMainContent && (
              <SettingsOptionCardContentSwitch
                Icon={IconFileText}
                title="Main content only"
                description="Skip navigation, headers and footers."
                checked={form.onlyMainContent}
                onChange={(onlyMainContent) => onChange({ onlyMainContent })}
                divider
              />
            )}
            {isSearch && (
              <SettingsOptionCardContentSwitch
                Icon={IconFileText}
                title="Scrape result pages"
                description="Fetch each result as Markdown. Slower."
                checked={form.scrapeSearchResults}
                onChange={(scrapeSearchResults) =>
                  onChange({ scrapeSearchResults })
                }
                divider
              />
            )}
            <SettingsOptionCardContentSwitch
              Icon={IconDatabase}
              title="Save to Web Scrapes"
              description="Keep the result as a Web Scrape record."
              checked={form.saveToCrm}
              onChange={(saveToCrm) => onChange({ saveToCrm })}
            />
          </Card.Root>

          <StyledActions>
            <Button
              type="submit"
              variant="solid"
              color="accent"
              loading={isRunning}
              disabled={isRunning || !isFirecrawlRunFormReady(form)}
            >
              {SUBMIT_LABEL_BY_ACTION[form.action]}
            </Button>
          </StyledActions>
        </StyledSettingsSectionStack>
      </form>
    </Section.Root>
  );
};
