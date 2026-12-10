import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { t } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

type AiModelFormError = {
  field: keyof AiModelFormValues;
  message: string;
};

type AiModelPriceField =
  | 'inputCostPerMillionTokens'
  | 'outputCostPerMillionTokens'
  | 'cachedInputCostPerMillionTokens'
  | 'cacheCreationCostPerMillionTokens';

const PRICE_FIELDS: AiModelPriceField[] = [
  'inputCostPerMillionTokens',
  'outputCostPerMillionTokens',
  'cachedInputCostPerMillionTokens',
  'cacheCreationCostPerMillionTokens',
];

const isInvalidLimit = (rawValue: string) => {
  if (rawValue.trim() === '') {
    return false;
  }

  const parsedValue = Number(rawValue);

  return !Number.isInteger(parsedValue) || parsedValue <= 0;
};

const isInvalidPrice = (rawValue: string) => {
  if (rawValue.trim() === '') {
    return false;
  }

  const parsedValue = Number(rawValue);

  return !Number.isFinite(parsedValue) || parsedValue < 0;
};

export const validateAiModelFormValues = (
  values: AiModelFormValues,
): AiModelFormError | undefined => {
  if (!values.name.trim()) {
    return { field: 'name', message: t`Model ID is required` };
  }

  if (!values.label.trim()) {
    return { field: 'label', message: t`Label is required` };
  }

  const invalidPriceField = PRICE_FIELDS.find((field) =>
    isInvalidPrice(values[field]),
  );

  if (isDefined(invalidPriceField)) {
    return {
      field: invalidPriceField,
      message: t`Price must be a number greater than or equal to 0`,
    };
  }

  if (isInvalidLimit(values.contextWindowTokens)) {
    return {
      field: 'contextWindowTokens',
      message: t`Context window must be a positive integer`,
    };
  }

  if (isInvalidLimit(values.maxOutputTokens)) {
    return {
      field: 'maxOutputTokens',
      message: t`Max output must be a positive integer`,
    };
  }

  return undefined;
};
