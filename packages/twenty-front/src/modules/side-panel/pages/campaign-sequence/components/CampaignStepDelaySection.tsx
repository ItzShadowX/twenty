import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { type CampaignStepDelay } from 'twenty-shared/types';
import { SegmentedControl } from 'twenty-ui/components/input';
import { Checkbox, Field } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { FormDateTimeFieldInput } from '@/object-record/record-field/ui/form-types/components/FormDateTimeFieldInput';
import { FormNumberFieldInput } from '@/object-record/record-field/ui/form-types/components/FormNumberFieldInput';
import { FormFieldInputContainer } from '@/ui/input/components/FormFieldInputContainer';

const StyledDurationRow = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[2]};
  grid-template-columns: repeat(3, 1fr);
`;

const StyledCheckboxRow = styled.label`
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

type CampaignStepDelaySectionProps = {
  delayBefore: CampaignStepDelay;
  readonly: boolean;
  onChange: (nextDelay: CampaignStepDelay) => void;
};

export const CampaignStepDelaySection = ({
  delayBefore,
  readonly,
  onChange,
}: CampaignStepDelaySectionProps) => {
  const { t } = useLingui();

  const handleModeChange = (nextMode: string) => {
    if (readonly) {
      return;
    }

    if (nextMode === 'IMMEDIATE') {
      onChange({ mode: 'IMMEDIATE' });

      return;
    }

    if (nextMode === 'UNTIL_DATE') {
      onChange({
        mode: 'UNTIL_DATE',
        scheduledDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });

      return;
    }

    onChange({
      mode: 'DURATION',
      days: 2,
      hours: 0,
      minutes: 0,
      countBusinessDaysOnly: false,
    });
  };

  return (
    <FormFieldInputContainer>
      <Field.Label>{t`Wait before this step`}</Field.Label>
      <SegmentedControl
        aria-label={t`Wait before this step`}
        value={delayBefore.mode}
        onValueChange={handleModeChange}
        options={[
          { value: 'IMMEDIATE', label: t`Immediately` },
          { value: 'DURATION', label: t`Wait` },
          { value: 'UNTIL_DATE', label: t`Specific date` },
        ]}
      />

      {delayBefore.mode === 'DURATION' && (
        <>
          <StyledDurationRow>
            <FormNumberFieldInput
              label={t`Days`}
              defaultValue={delayBefore.days}
              readonly={readonly}
              onChange={(value) =>
                onChange({
                  ...delayBefore,
                  days: Math.max(0, Math.min(365, Number(value ?? 0))),
                })
              }
            />
            <FormNumberFieldInput
              label={t`Hours`}
              defaultValue={delayBefore.hours}
              readonly={readonly}
              onChange={(value) =>
                onChange({
                  ...delayBefore,
                  hours: Math.max(0, Math.min(23, Number(value ?? 0))),
                })
              }
            />
            <FormNumberFieldInput
              label={t`Minutes`}
              defaultValue={delayBefore.minutes}
              readonly={readonly}
              onChange={(value) =>
                onChange({
                  ...delayBefore,
                  minutes: Math.max(0, Math.min(59, Number(value ?? 0))),
                })
              }
            />
          </StyledDurationRow>
          <StyledCheckboxRow>
            <Checkbox
              checked={delayBefore.countBusinessDaysOnly}
              disabled={readonly}
              onCheckedChange={(checked: boolean) =>
                onChange({
                  ...delayBefore,
                  countBusinessDaysOnly: checked,
                })
              }
            />
            <Text size="sm" color="secondary">
              {t`Count sending schedule days only`}
            </Text>
          </StyledCheckboxRow>
        </>
      )}

      {delayBefore.mode === 'UNTIL_DATE' && (
        <FormDateTimeFieldInput
          label={t`Wait until`}
          defaultValue={delayBefore.scheduledDate}
          readonly={readonly}
          onChange={(value) => {
            if (typeof value === 'string' && value.length > 0) {
              onChange({ mode: 'UNTIL_DATE', scheduledDate: value });
            }
          }}
        />
      )}
    </FormFieldInputContainer>
  );
};
