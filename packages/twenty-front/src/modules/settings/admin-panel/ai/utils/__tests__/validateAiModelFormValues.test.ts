import { EMPTY_AI_MODEL_FORM_VALUES } from '@/settings/admin-panel/ai/constants/EmptyAiModelFormValues';
import { validateAiModelFormValues } from '@/settings/admin-panel/ai/utils/validateAiModelFormValues';

const validValues = {
  ...EMPTY_AI_MODEL_FORM_VALUES,
  name: 'gpt-4o',
  label: 'GPT-4o',
};

describe('validateAiModelFormValues', () => {
  it('should accept valid values', () => {
    expect(
      validateAiModelFormValues({
        ...validValues,
        inputCostPerMillionTokens: '1.25',
        cachedInputCostPerMillionTokens: '0',
      }),
    ).toBeUndefined();
  });

  it.each(['1,25', 'abc', '-1', 'Infinity'])(
    'should reject the price "%s"',
    (price) => {
      expect(
        validateAiModelFormValues({
          ...validValues,
          cachedInputCostPerMillionTokens: price,
        })?.field,
      ).toBe('cachedInputCostPerMillionTokens');
    },
  );

  it('should reject a non integer context window', () => {
    expect(
      validateAiModelFormValues({ ...validValues, contextWindowTokens: '1.5' })
        ?.field,
    ).toBe('contextWindowTokens');
  });
});
