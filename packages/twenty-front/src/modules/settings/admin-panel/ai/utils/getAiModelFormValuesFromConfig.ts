import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { type StoredAiModelConfig } from '@/settings/admin-panel/ai/types/StoredAiModelConfig';
import { isDefined } from 'twenty-shared/utils';

const toInputValue = (value: number | undefined) =>
  isDefined(value) ? String(value) : '';

export const getAiModelFormValuesFromConfig = (
  config: StoredAiModelConfig,
): AiModelFormValues => ({
  name: config.name,
  label: config.label,
  inputCostPerMillionTokens: toInputValue(config.inputCostPerMillionTokens),
  outputCostPerMillionTokens: toInputValue(config.outputCostPerMillionTokens),
  cachedInputCostPerMillionTokens: toInputValue(
    config.cachedInputCostPerMillionTokens,
  ),
  cacheCreationCostPerMillionTokens: toInputValue(
    config.cacheCreationCostPerMillionTokens,
  ),
  contextWindowTokens: toInputValue(config.contextWindowTokens),
  maxOutputTokens: toInputValue(config.maxOutputTokens),
  modalities: config.modalities ?? [],
  supportsReasoning: config.supportsReasoning ?? false,
});
