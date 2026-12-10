import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';

export const EMPTY_AI_MODEL_FORM_VALUES: AiModelFormValues = {
  name: '',
  label: '',
  inputCostPerMillionTokens: '',
  outputCostPerMillionTokens: '',
  cachedInputCostPerMillionTokens: '',
  cacheCreationCostPerMillionTokens: '',
  contextWindowTokens: '',
  maxOutputTokens: '',
  modalities: [],
  supportsReasoning: false,
};
