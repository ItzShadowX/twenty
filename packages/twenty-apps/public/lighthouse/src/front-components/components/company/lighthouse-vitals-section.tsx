import { Section } from 'twenty-ui/components/layout';
import { DetailsRow } from 'twenty-ui/components/data-display';
import { Status } from 'twenty-ui/primitives/data-display';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import { StyledStack } from 'src/front-components/components/company/section-styles';
import { type LighthouseAuditItem } from 'src/front-components/types/company-lighthouse.type';
import { getMetricBand } from 'src/front-components/utils/score-display.util';

type LighthouseVitalsSectionProps = {
  audit: LighthouseAuditItem;
};

const FIELD_DATA_DISPLAY: Record<
  string,
  { label: string; color: 'green' | 'orange' | 'red' | 'gray' }
> = {
  FAST: { label: 'Fast', color: 'green' },
  AVERAGE: { label: 'Needs improvement', color: 'orange' },
  SLOW: { label: 'Slow', color: 'red' },
  NO_DATA: { label: 'Not enough traffic for Google data', color: 'gray' },
};

const formatValue = (
  value: number | null | undefined,
  unit: string,
  decimals: number,
) =>
  value === null || value === undefined
    ? null
    : `${value.toFixed(decimals)}${unit}`;

export const LighthouseVitalsSection = ({
  audit,
}: LighthouseVitalsSectionProps) => {
  const fieldData =
    FIELD_DATA_DISPLAY[audit.fieldDataCategory ?? 'NO_DATA'] ??
    FIELD_DATA_DISPLAY.NO_DATA;
  const rows = [
    {
      label: 'Largest Contentful Paint',
      hint: 'Good under 2.5 s',
      value: formatValue(audit.lcpSeconds, ' s', 1),
      color: getMetricBand(audit.lcpSeconds, { good: 2.5, poor: 4 }),
    },
    {
      label: 'Total Blocking Time',
      hint: 'Good under 200 ms',
      value: formatValue(audit.tbtMs, ' ms', 0),
      color: getMetricBand(audit.tbtMs, { good: 200, poor: 600 }),
    },
    {
      label: 'Cumulative Layout Shift',
      hint: 'Good under 0.1',
      value: formatValue(audit.cls, '', 3),
      color: getMetricBand(audit.cls, { good: 0.1, poor: 0.25 }),
    },
    {
      label: 'First Contentful Paint',
      hint: 'Good under 1.8 s',
      value: formatValue(audit.fcpSeconds, ' s', 1),
      color: getMetricBand(audit.fcpSeconds, { good: 1.8, poor: 3 }),
    },
    {
      label: 'Speed Index',
      hint: 'Good under 3.4 s',
      value: formatValue(audit.speedIndexSeconds, ' s', 1),
      color: getMetricBand(audit.speedIndexSeconds, { good: 3.4, poor: 5.8 }),
    },
  ].filter((row) => row.value !== null);

  return (
    <Section.Root>
      <Section.Header
        title="Core Web Vitals"
        description="Lab measurements from this audit. Real-user data comes from the Chrome UX Report."
      />
      <Card.Root fullWidth>
        <Card.Content>
          <StyledStack>
            {rows.map((row) => (
              <DetailsRow key={row.label} label={row.label} labelWidth="180px">
                <Status color={row.color}>{row.value}</Status>
                <Text size="xs" color="tertiary">
                  {row.hint}
                </Text>
              </DetailsRow>
            ))}
            <DetailsRow label="Real-user speed" labelWidth="180px">
              <Status color={fieldData.color}>{fieldData.label}</Status>
            </DetailsRow>
          </StyledStack>
        </Card.Content>
      </Card.Root>
    </Section.Root>
  );
};
