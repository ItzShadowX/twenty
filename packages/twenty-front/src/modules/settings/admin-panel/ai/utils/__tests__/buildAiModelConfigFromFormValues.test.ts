import { EMPTY_AI_MODEL_FORM_VALUES } from '@/settings/admin-panel/ai/constants/EmptyAiModelFormValues';
import { buildAiModelConfigFromFormValues } from '@/settings/admin-panel/ai/utils/buildAiModelConfigFromFormValues';
import { getAiModelFormValuesFromConfig } from '@/settings/admin-panel/ai/utils/getAiModelFormValuesFromConfig';

describe('buildAiModelConfigFromFormValues', () => {
  it('should build a config from empty form values', () => {
    expect(
      buildAiModelConfigFromFormValues({
        ...EMPTY_AI_MODEL_FORM_VALUES,
        name: ' gpt-4o ',
        label: ' GPT-4o ',
      }),
    ).toEqual({
      name: 'gpt-4o',
      label: 'GPT-4o',
      inputCostPerMillionTokens: 0,
      outputCostPerMillionTokens: 0,
      supportsReasoning: false,
    });
  });

  it('should keep fields the form does not edit and drop cleared ones', () => {
    const storedConfig = {
      name: 'auto',
      label: 'Auto',
      inputCostPerMillionTokens: 1,
      outputCostPerMillionTokens: 2,
      cachedInputCostPerMillionTokens: 0.5,
      contextWindowTokens: 128000,
      modalities: ['image'],
      efforts: ['low', 'high'],
      dataResidency: 'eu',
      source: 'manual',
    };

    const formValues = {
      ...getAiModelFormValuesFromConfig(storedConfig),
      label: 'Auto (updated)',
      cachedInputCostPerMillionTokens: '',
      contextWindowTokens: '',
      modalities: [],
      maxOutputTokens: '4096',
    };

    expect(buildAiModelConfigFromFormValues(formValues, storedConfig)).toEqual({
      name: 'auto',
      label: 'Auto (updated)',
      inputCostPerMillionTokens: 1,
      outputCostPerMillionTokens: 2,
      maxOutputTokens: 4096,
      supportsReasoning: false,
      efforts: ['low', 'high'],
      dataResidency: 'eu',
    });
  });

  it('should not add token prices that were blank and unset when editing', () => {
    const storedConfig = {
      name: 'whisper',
      label: 'Whisper',
      kind: 'transcription',
      costPerMinute: 0.006,
    };

    expect(
      buildAiModelConfigFromFormValues(
        {
          ...getAiModelFormValuesFromConfig(storedConfig),
          label: 'Whisper v3',
        },
        storedConfig,
      ),
    ).toEqual({
      name: 'whisper',
      label: 'Whisper v3',
      kind: 'transcription',
      costPerMinute: 0.006,
      supportsReasoning: false,
    });
  });
});
