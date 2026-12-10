import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { type StoredAiModelConfig } from '@/settings/admin-panel/ai/types/StoredAiModelConfig';
import { isDefined } from 'twenty-shared/utils';

const parseOptionalNumber = (rawValue: string) =>
  rawValue.trim() === '' ? undefined : Number(rawValue);

export const buildAiModelConfigFromFormValues = (
  values: AiModelFormValues,
  storedConfig?: StoredAiModelConfig,
) => {
  // The form only covers part of the schema, so the rest of the stored model must survive a save
  const {
    source: _source,
    inputCostPerMillionTokens: _inputCostPerMillionTokens,
    outputCostPerMillionTokens: _outputCostPerMillionTokens,
    cachedInputCostPerMillionTokens: _cachedInputCostPerMillionTokens,
    cacheCreationCostPerMillionTokens: _cacheCreationCostPerMillionTokens,
    contextWindowTokens: _contextWindowTokens,
    maxOutputTokens: _maxOutputTokens,
    modalities: _modalities,
    ...preservedConfig
  } = storedConfig ?? {};

  const isNewModel = !isDefined(storedConfig);
  const defaultTokenPrice = isNewModel ? 0 : undefined;

  const inputCost =
    parseOptionalNumber(values.inputCostPerMillionTokens) ?? defaultTokenPrice;
  const outputCost =
    parseOptionalNumber(values.outputCostPerMillionTokens) ?? defaultTokenPrice;
  const cachedInputCost = parseOptionalNumber(
    values.cachedInputCostPerMillionTokens,
  );
  const cacheCreationCost = parseOptionalNumber(
    values.cacheCreationCostPerMillionTokens,
  );
  const contextWindowTokens = parseOptionalNumber(values.contextWindowTokens);
  const maxOutputTokens = parseOptionalNumber(values.maxOutputTokens);

  return {
    ...preservedConfig,
    name: values.name.trim(),
    label: values.label.trim(),
    ...(isDefined(inputCost) && { inputCostPerMillionTokens: inputCost }),
    ...(isDefined(outputCost) && { outputCostPerMillionTokens: outputCost }),
    ...(isDefined(cachedInputCost) && {
      cachedInputCostPerMillionTokens: cachedInputCost,
    }),
    ...(isDefined(cacheCreationCost) && {
      cacheCreationCostPerMillionTokens: cacheCreationCost,
    }),
    ...(isDefined(contextWindowTokens) && { contextWindowTokens }),
    ...(isDefined(maxOutputTokens) && { maxOutputTokens }),
    ...(values.modalities.length > 0 && { modalities: values.modalities }),
    supportsReasoning: values.supportsReasoning,
  };
};
