import { isNonEmptyString } from '@sniptt/guards';
import { Section } from 'twenty-ui/components/layout';
import { TextLink } from 'twenty-ui/components/data-display';
import { IconSearch } from 'twenty-ui/icon';
import { Status, Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  WEB_SIGNAL_IMPORTANCE_OPTIONS,
  WEB_SIGNAL_TYPE_OPTIONS,
} from 'src/constants/universal-identifiers';
import {
  StyledActions,
  StyledListItem,
  StyledListItemHeader,
  StyledListItemTitle,
} from 'src/front-components/components/company/company-section-styles';
import { type WebSignalItem } from 'src/front-components/types/company-intelligence.type';
import { formatRelativeDate } from 'src/front-components/utils/format-relative-date.util';
import { getOptionDisplay } from 'src/front-components/utils/option-display.util';

type CompanySignalsSectionProps = {
  signals: WebSignalItem[];
  isBusy: boolean;
  onScanNews: () => void;
};

export const CompanySignalsSection = ({
  signals,
  isBusy,
  onScanNews,
}: CompanySignalsSectionProps) => (
  <Section.Root>
    <Section.Header
      title="Signals"
      description={
        signals.length > 0
          ? 'Recent changes and news. Signals also appear on the company timeline.'
          : 'No signals yet. Watch the website or scan the news to start collecting them.'
      }
      actions={
        <Button
          type="button"
          size="sm"
          variant="outline"
          startIcon={<IconSearch size={14} />}
          disabled={isBusy}
          onClick={onScanNews}
        >
          Scan news
        </Button>
      }
    />
    {signals.length > 0 && (
      <Card.Root fullWidth>
        {signals.map((signal, index) => {
          const signalType = getOptionDisplay(
            WEB_SIGNAL_TYPE_OPTIONS,
            signal.signalType,
          );
          const importance = getOptionDisplay(
            WEB_SIGNAL_IMPORTANCE_OPTIONS,
            signal.importance,
          );

          return (
            <Card.Content key={signal.id} divider={index > 0}>
              <StyledListItem>
                <StyledListItemHeader>
                  <StyledListItemTitle>
                    {signalType && (
                      <Tag color={signalType.color}>{signalType.label}</Tag>
                    )}
                    <Text size="sm" weight="medium">
                      {signal.name ?? 'Signal'}
                    </Text>
                  </StyledListItemTitle>
                  <StyledActions>
                    {importance && signal.importance !== 'LOW' && (
                      <Status
                        color={
                          importance.color === 'transparent'
                            ? 'gray'
                            : importance.color
                        }
                      >
                        {importance.label}
                      </Status>
                    )}
                    <Text size="xs" color="tertiary">
                      {formatRelativeDate(signal.detectedAt)}
                    </Text>
                  </StyledActions>
                </StyledListItemHeader>
                {isNonEmptyString(signal.summary) && (
                  <Text size="sm" color="secondary">
                    {signal.summary}
                  </Text>
                )}
                {isNonEmptyString(signal.sourceUrl) && (
                  <TextLink
                    href={signal.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {signal.sourceUrl}
                  </TextLink>
                )}
              </StyledListItem>
            </Card.Content>
          );
        })}
      </Card.Root>
    )}
  </Section.Root>
);
