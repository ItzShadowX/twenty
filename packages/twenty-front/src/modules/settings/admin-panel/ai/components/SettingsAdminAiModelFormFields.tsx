import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { TextInput } from '@/ui/input/components/TextInput';
import { styled } from '@linaria/react';
import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { type Control, Controller } from 'react-hook-form';
import { Section } from 'twenty-ui/components/layout';
import { Checkbox, Switch } from 'twenty-ui/primitives/input';
import { themeCssVariables } from 'twenty-ui/theme';

const StyledComboInputContainer = styled.div`
  display: flex;
  flex-direction: row;
  gap: ${themeCssVariables.spacing[4]};
`;

const MODALITY_OPTIONS = [
  { value: 'image', label: msg`Image` },
  { value: 'pdf', label: msg`PDF` },
  { value: 'audio', label: msg`Audio` },
  { value: 'video', label: msg`Video` },
];

const StyledCheckboxRow = styled.div`
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[1]} 0;
`;

const StyledModalitiesContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

type SettingsAdminAiModelFormFieldsProps = {
  control: Control<AiModelFormValues>;
};

export const SettingsAdminAiModelFormFields = ({
  control,
}: SettingsAdminAiModelFormFieldsProps) => {
  const { t } = useLingui();

  return (
    <>
      <Section.Root>
        <Section.Header
          title={t`Label`}
          description={t`Display name for the model`}
        />
        <Controller
          name="label"
          control={control}
          render={({ field: { onChange, value }, fieldState: { error } }) => (
            <TextInput
              value={value}
              onChange={onChange}
              placeholder={t`e.g. GPT-4o`}
              fullWidth
              error={error?.message}
            />
          )}
        />
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Pricing`}
          description={t`Cost per million tokens (USD)`}
        />
        <StyledComboInputContainer>
          <Controller
            name="inputCostPerMillionTokens"
            control={control}
            render={({ field: { onChange, value }, fieldState: { error } }) => (
              <TextInput
                label={t`Input`}
                value={value}
                onChange={onChange}
                placeholder={t`e.g. 2.50`}
                error={error?.message}
                fullWidth
              />
            )}
          />
          <Controller
            name="outputCostPerMillionTokens"
            control={control}
            render={({ field: { onChange, value }, fieldState: { error } }) => (
              <TextInput
                label={t`Output`}
                value={value}
                onChange={onChange}
                placeholder={t`e.g. 10.00`}
                error={error?.message}
                fullWidth
              />
            )}
          />
        </StyledComboInputContainer>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Cache pricing`}
          description={t`Cost per million tokens for cached input (USD)`}
        />
        <StyledComboInputContainer>
          <Controller
            name="cachedInputCostPerMillionTokens"
            control={control}
            render={({ field: { onChange, value }, fieldState: { error } }) => (
              <TextInput
                label={t`Cache read`}
                value={value}
                onChange={onChange}
                placeholder={t`e.g. 1.25`}
                error={error?.message}
                fullWidth
              />
            )}
          />
          <Controller
            name="cacheCreationCostPerMillionTokens"
            control={control}
            render={({ field: { onChange, value }, fieldState: { error } }) => (
              <TextInput
                label={t`Cache write`}
                value={value}
                onChange={onChange}
                placeholder={t`e.g. 3.75`}
                error={error?.message}
                fullWidth
              />
            )}
          />
        </StyledComboInputContainer>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Limits`}
          description={t`Token limits for context and output`}
        />
        <StyledComboInputContainer>
          <Controller
            name="contextWindowTokens"
            control={control}
            render={({ field: { onChange, value }, fieldState: { error } }) => (
              <TextInput
                label={t`Context window`}
                value={value}
                onChange={onChange}
                placeholder={t`e.g. 128000`}
                fullWidth
                error={error?.message}
              />
            )}
          />
          <Controller
            name="maxOutputTokens"
            control={control}
            render={({ field: { onChange, value }, fieldState: { error } }) => (
              <TextInput
                label={t`Max output`}
                value={value}
                onChange={onChange}
                placeholder={t`e.g. 16384`}
                fullWidth
                error={error?.message}
              />
            )}
          />
        </StyledComboInputContainer>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Supported input types`}
          description={t`Types of content this model can process besides text`}
        />
        <Controller
          name="modalities"
          control={control}
          render={({ field: { onChange, value } }) => (
            <StyledModalitiesContainer>
              {MODALITY_OPTIONS.map((option) => {
                const isChecked = value.includes(option.value);
                const label = t(option.label);

                return (
                  <StyledCheckboxRow
                    key={option.value}
                    onClick={() => {
                      const updated = isChecked
                        ? value.filter((modality) => modality !== option.value)
                        : [...value, option.value];

                      onChange(updated);
                    }}
                  >
                    <Checkbox
                      aria-label={label}
                      checked={isChecked}
                      onCheckedChange={(isChecked) => {
                        const updated = isChecked
                          ? [...value, option.value]
                          : value.filter(
                              (modality) => modality !== option.value,
                            );

                        onChange(updated);
                      }}
                      onClick={(event) => event.stopPropagation()}
                    />
                    <span>{label}</span>
                  </StyledCheckboxRow>
                );
              })}
            </StyledModalitiesContainer>
          )}
        />
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Supports reasoning`}
          description={t`Whether this model supports chain-of-thought reasoning`}
        />
        <Controller
          name="supportsReasoning"
          control={control}
          render={({ field: { onChange, value } }) => (
            <Switch
              aria-label={t`Supports reasoning`}
              checked={value}
              onCheckedChange={onChange}
            />
          )}
        />
      </Section.Root>
    </>
  );
};
