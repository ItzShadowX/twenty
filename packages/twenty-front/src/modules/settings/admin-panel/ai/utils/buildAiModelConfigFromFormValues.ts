import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { type StoredAiModelConfig } from '@/settings/admin-panel/ai/types/StoredAiModelConfig';

// Fields not edited by the form (kind, efforts, benchmarks...) are carried over from the stored config
export const buildAiModelConfigFromFormValues = (
  values: AiModelFormValues,
  storedConfig?: StoredAiModelConfig,
) => {
  const {
    source: _source,
    cachedInputCostPerMillionTokens: _cachedInputCostPerMillionTokens,
    cacheCreationCostPerMillionTokens: _cacheCreationCostPerMillionTokens,
    contextWindowTokens: _contextWindowTokens,
    maxOutputTokens: _maxOutputTokens,
    modalities: _modalities,
    ...preservedConfig
  } = storedConfig ?? {};

  const cachedInput = parseFloat(values.cachedInputCostPerMillionTokens);
  const cacheCreation = parseFloat(values.cacheCreationCostPerMillionTokens);
  const contextWindowTokens = Number(values.contextWindowTokens);
  const maxOutputTokens = Number(values.maxOutputTokens);

  return {
    ...preservedConfig,
    name: values.name.trim(),
    label: values.label.trim(),
    inputCostPerMillionTokens: parseFloat(
      values.inputCostPerMillionTokens || '0',
    ),
    outputCostPerMillionTokens: parseFloat(
      values.outputCostPerMillionTokens || '0',
    ),
    ...(isFinite(cachedInput) && {
      cachedInputCostPerMillionTokens: cachedInput,
    }),
    ...(isFinite(cacheCreation) && {
      cacheCreationCostPerMillionTokens: cacheCreation,
    }),
    ...(contextWindowTokens > 0 && { contextWindowTokens }),
    ...(maxOutputTokens > 0 && { maxOutputTokens }),
    ...(values.modalities.length > 0 && { modalities: values.modalities }),
    supportsReasoning: values.supportsReasoning,
  };
};
