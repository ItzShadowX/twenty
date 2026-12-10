import { isNonEmptyString } from '@sniptt/guards';
import { type FormEvent, useState } from 'react';
import { Section } from 'twenty-ui/components/layout';
import { TextLink } from 'twenty-ui/components/data-display';
import {
  IconEye,
  IconEyeOff,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlus,
  IconRefresh,
} from 'twenty-ui/icon';
import { Status, Tag } from 'twenty-ui/primitives/data-display';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import { TRACKED_PAGE_TYPE_OPTIONS } from 'src/constants/universal-identifiers';
import {
  StyledActions,
  StyledInlineForm,
  StyledListItem,
  StyledListItemHeader,
  StyledListItemTitle,
  StyledStack,
} from 'src/front-components/components/company/company-section-styles';
import { type TrackedPageItem } from 'src/front-components/types/company-intelligence.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getOptionDisplay } from 'src/front-components/utils/option-display.util';

type CompanyMonitoringSectionProps = {
  trackedPages: TrackedPageItem[];
  hasDomain: boolean;
  isBusy: boolean;
  onWatch: (watch: boolean) => void;
  onCheckNow: () => void;
  onTrackUrl: (url: string) => Promise<boolean>;
  onSetPageActive: (trackedPageId: string, isActive: boolean) => void;
};

const describePage = (page: TrackedPageItem): string => {
  if (!page.isActive) {
    return 'Paused';
  }

  if (page.checkStatus === 'ERROR' && isNonEmptyString(page.lastError)) {
    return page.lastError;
  }

  if (!isNonEmptyString(page.lastCheckedAt)) {
    return 'First check pending';
  }

  const lastChange = isNonEmptyString(page.lastChangedAt)
    ? `changed ${formatRelativeDate(page.lastChangedAt)}`
    : 'no changes yet';

  return `Checked ${formatRelativeDate(page.lastCheckedAt)}, ${lastChange}`;
};

export const CompanyMonitoringSection = ({
  trackedPages,
  hasDomain,
  isBusy,
  onWatch,
  onCheckNow,
  onTrackUrl,
  onSetPageActive,
}: CompanyMonitoringSectionProps) => {
  const [newUrl, setNewUrl] = useState('');
  const activeCount = trackedPages.filter((page) => page.isActive).length;
  const isWatching = activeCount > 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isNonEmptyString(newUrl.trim())) {
      return;
    }

    if (await onTrackUrl(newUrl.trim())) {
      setNewUrl('');
    }
  };

  return (
    <Section.Root>
      <Section.Header
        title="Website monitoring"
        description={
          isWatching
            ? `Watching ${activeCount} page${activeCount === 1 ? '' : 's'}. Meaningful changes and news show up as signals.`
            : 'Watch pricing, careers, news and changelog pages, plus news coverage, and get signals when something changes.'
        }
        actions={
          <StyledActions>
            {isWatching && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                startIcon={<IconRefresh size={14} />}
                disabled={isBusy}
                onClick={onCheckNow}
              >
                Check now
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={isWatching ? 'outline' : 'solid'}
              color={isWatching ? 'neutral' : 'accent'}
              startIcon={
                isWatching ? <IconEyeOff size={14} /> : <IconEye size={14} />
              }
              disabled={isBusy || (!isWatching && !hasDomain)}
              onClick={() => onWatch(!isWatching)}
            >
              {isWatching ? 'Stop watching' : 'Watch website'}
            </Button>
          </StyledActions>
        }
      />
      <StyledStack>
        {trackedPages.length > 0 && (
          <Card.Root fullWidth>
            {trackedPages.map((page, index) => {
              const pageType = getOptionDisplay(
                TRACKED_PAGE_TYPE_OPTIONS,
                page.pageType,
              );

              return (
                <Card.Content key={page.id} divider={index > 0}>
                  <StyledListItem>
                    <StyledListItemHeader>
                      <StyledListItemTitle>
                        {pageType && (
                          <Tag color={pageType.color}>{pageType.label}</Tag>
                        )}
                        {isNonEmptyString(page.url) ? (
                          <TextLink
                            href={page.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {page.name ?? page.url}
                          </TextLink>
                        ) : (
                          <Text size="sm">{page.name ?? 'Tracked page'}</Text>
                        )}
                      </StyledListItemTitle>
                      <StyledActions>
                        {page.checkStatus === 'ERROR' && page.isActive && (
                          <Status color="red">Error</Status>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={page.isActive ? 'Pause' : 'Resume'}
                          startIcon={
                            page.isActive ? (
                              <IconPlayerPause size={14} />
                            ) : (
                              <IconPlayerPlay size={14} />
                            )
                          }
                          disabled={isBusy}
                          onClick={() =>
                            onSetPageActive(page.id, !page.isActive)
                          }
                        >
                          {page.isActive ? 'Pause' : 'Resume'}
                        </Button>
                      </StyledActions>
                    </StyledListItemHeader>
                    <Text size="xs" color="tertiary">
                      {describePage(page)}
                    </Text>
                    {page.isActive &&
                      isNonEmptyString(page.lastChangeSummary) && (
                        <Text size="sm" color="secondary">
                          {page.lastChangeSummary}
                        </Text>
                      )}
                  </StyledListItem>
                </Card.Content>
              );
            })}
          </Card.Root>
        )}
        <StyledInlineForm onSubmit={(event) => void handleSubmit(event)}>
          <Input
            type="url"
            autoComplete="off"
            placeholder="Track another page, for example https://example.com/pricing"
            value={newUrl}
            onValueChange={setNewUrl}
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            startIcon={<IconPlus size={14} />}
            disabled={isBusy || !isNonEmptyString(newUrl.trim())}
          >
            Track
          </Button>
        </StyledInlineForm>
      </StyledStack>
    </Section.Root>
  );
};
