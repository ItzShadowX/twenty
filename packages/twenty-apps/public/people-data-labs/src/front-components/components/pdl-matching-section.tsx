import { enqueueSnackbar } from 'twenty-sdk/front-component';
import { Section } from 'twenty-ui/components/layout';

import { DEFAULT_MIN_LIKELIHOOD } from 'src/constants/default-min-likelihood';
import { DEFAULT_WEAK_IDENTIFIER_MIN_LIKELIHOOD } from 'src/constants/default-weak-identifier-min-likelihood';
import { LIKELIHOOD_RANGE } from 'src/constants/likelihood-range';
import { PDL_COMPANY_MIN_LIKELIHOOD_ENV_VAR_NAME } from 'src/constants/pdl-company-min-likelihood-env-var-name';
import { PDL_COMPANY_REQUIRED_FIELD_OPTIONS } from 'src/constants/pdl-company-required-field-options';
import { PDL_COMPANY_REQUIRED_FIELDS_ENV_VAR_NAME } from 'src/constants/pdl-company-required-fields-env-var-name';
import { PDL_COMPANY_WEAK_IDENTIFIER_MIN_LIKELIHOOD_ENV_VAR_NAME } from 'src/constants/pdl-company-weak-identifier-min-likelihood-env-var-name';
import { PDL_PERSON_MIN_LIKELIHOOD_ENV_VAR_NAME } from 'src/constants/pdl-person-min-likelihood-env-var-name';
import { PDL_PERSON_REQUIRED_FIELD_OPTIONS } from 'src/constants/pdl-person-required-field-options';
import { PDL_PERSON_REQUIRED_FIELDS_ENV_VAR_NAME } from 'src/constants/pdl-person-required-fields-env-var-name';
import { PDL_PERSON_WEAK_IDENTIFIER_MIN_LIKELIHOOD_ENV_VAR_NAME } from 'src/constants/pdl-person-weak-identifier-min-likelihood-env-var-name';
import { PdlRequiredFieldsSelect } from 'src/front-components/components/pdl-required-fields-select';
import { SettingsNumberField } from 'src/front-components/components/settings-number-field';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { saveApplicationVariables } from 'src/front-components/utils/save-application-variables';

const LIKELIHOOD_FIELDS = [
  {
    label: 'Minimum likelihood for people',
    description:
      'Minimum match likelihood for people enrichment. An explicit workflow minimum takes precedence.',
    variableName: PDL_PERSON_MIN_LIKELIHOOD_ENV_VAR_NAME,
    fallback: DEFAULT_MIN_LIKELIHOOD,
  },
  {
    label: 'Minimum likelihood for name-based people matches',
    description:
      'Used when a person is matched by name and company. The higher of this and the people minimum applies.',
    variableName: PDL_PERSON_WEAK_IDENTIFIER_MIN_LIKELIHOOD_ENV_VAR_NAME,
    fallback: DEFAULT_WEAK_IDENTIFIER_MIN_LIKELIHOOD,
  },
  {
    label: 'Minimum likelihood for companies',
    description:
      'Minimum match likelihood for company enrichment. An explicit workflow minimum takes precedence.',
    variableName: PDL_COMPANY_MIN_LIKELIHOOD_ENV_VAR_NAME,
    fallback: DEFAULT_MIN_LIKELIHOOD,
  },
  {
    label: 'Minimum likelihood for name-based company matches',
    description:
      'Used when a company is matched by name only. The higher of this and the company minimum applies.',
    variableName: PDL_COMPANY_WEAK_IDENTIFIER_MIN_LIKELIHOOD_ENV_VAR_NAME,
    fallback: DEFAULT_WEAK_IDENTIFIER_MIN_LIKELIHOOD,
  },
];

export const PdlMatchingSection = () => {
  const save = async (updates: { key: string; value: string }[]) => {
    try {
      await saveApplicationVariables(updates);

      return true;
    } catch {
      await enqueueSnackbar({
        message: 'Could not save the setting. Try again.',
        variant: 'error',
      });

      return false;
    }
  };

  return (
    <Section.Root>
      <Section.Header
        title="Matching"
        description={`How confident a People Data Labs match must be, from ${LIKELIHOOD_RANGE.min} to ${LIKELIHOOD_RANGE.max}, and which fields it must include.`}
      />
      <StyledSettingsSectionStack>
        {LIKELIHOOD_FIELDS.map((field) => (
          <SettingsNumberField
            key={field.variableName}
            label={field.label}
            description={field.description}
            variableName={field.variableName}
            fallback={field.fallback}
            min={LIKELIHOOD_RANGE.min}
            max={LIKELIHOOD_RANGE.max}
            onSave={save}
          />
        ))}

        <PdlRequiredFieldsSelect
          label="Required fields for people matches"
          description="A match is used only if it has all of these fields. Workflow selections take precedence."
          variableName={PDL_PERSON_REQUIRED_FIELDS_ENV_VAR_NAME}
          options={PDL_PERSON_REQUIRED_FIELD_OPTIONS}
          onSave={save}
        />

        <PdlRequiredFieldsSelect
          label="Required fields for company matches"
          description="A match is used only if it has all of these fields. Workflow selections take precedence."
          variableName={PDL_COMPANY_REQUIRED_FIELDS_ENV_VAR_NAME}
          options={PDL_COMPANY_REQUIRED_FIELD_OPTIONS}
          onSave={save}
        />
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};
