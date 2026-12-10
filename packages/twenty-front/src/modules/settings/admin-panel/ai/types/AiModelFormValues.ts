export type AiModelFormValues = {
  name: string;
  label: string;
  inputCostPerMillionTokens: string;
  outputCostPerMillionTokens: string;
  cachedInputCostPerMillionTokens: string;
  cacheCreationCostPerMillionTokens: string;
  contextWindowTokens: string;
  maxOutputTokens: string;
  modalities: string[];
  supportsReasoning: boolean;
};
