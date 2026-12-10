import { AdminPanelAiProviderService } from 'src/engine/core-modules/admin-panel/services/admin-panel-ai-provider.service';
import { type CustomAiProviderAccessService } from 'src/engine/core-modules/enterprise/services/custom-ai-provider-access.service';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { type AiModelRegistryService } from 'src/engine/metadata-modules/ai/ai-models/services/ai-model-registry.service';
import { type DefaultAiCatalogService } from 'src/engine/metadata-modules/ai/ai-models/services/default-ai-catalog.service';

const buildProviders = () => ({
  gateway: {
    npm: '@ai-sdk/openai-compatible',
    baseUrl: 'https://gateway.example.com',
    models: [
      {
        name: 'auto',
        label: 'Auto',
        inputCostPerMillionTokens: 1,
        outputCostPerMillionTokens: 2,
        efforts: ['low', 'high'],
        source: 'manual',
      },
      { name: 'other', label: 'Other', source: 'manual' },
    ],
  },
});

const createService = ({ hasAccess = true } = {}) => {
  let storedProviders: Record<string, unknown> = buildProviders();

  const twentyConfigService = {
    get: jest.fn(() => storedProviders),
    set: jest.fn(async (_key: string, value: Record<string, unknown>) => {
      storedProviders = value;
    }),
  };

  const customAiProviderAccessService = {
    computeAccess: jest.fn(async () => ({ hasAccess, seatCount: 1 })),
  };

  const service = new AdminPanelAiProviderService(
    twentyConfigService as unknown as TwentyConfigService,
    customAiProviderAccessService as unknown as CustomAiProviderAccessService,
    {} as AiModelRegistryService,
    {} as DefaultAiCatalogService,
  );

  return {
    service,
    twentyConfigService,
    getStoredProviders: () =>
      storedProviders as ReturnType<typeof buildProviders>,
  };
};

describe('AdminPanelAiProviderService', () => {
  describe('updateModelInProvider', () => {
    it('should replace the model config and keep its source', async () => {
      const { service, getStoredProviders } = createService();

      await service.updateModelInProvider({
        providerName: 'gateway',
        modelName: 'auto',
        modelConfig: {
          name: 'auto',
          label: 'Auto (updated)',
          inputCostPerMillionTokens: 3,
          outputCostPerMillionTokens: 4,
          contextWindowTokens: 128000,
          efforts: ['low', 'high'],
        },
      });

      expect(getStoredProviders().gateway.models).toEqual([
        {
          name: 'auto',
          label: 'Auto (updated)',
          inputCostPerMillionTokens: 3,
          outputCostPerMillionTokens: 4,
          contextWindowTokens: 128000,
          efforts: ['low', 'high'],
          source: 'manual',
        },
        { name: 'other', label: 'Other', source: 'manual' },
      ]);
    });

    it('should reject a changed model name', async () => {
      const { service, twentyConfigService } = createService();

      await expect(
        service.updateModelInProvider({
          providerName: 'gateway',
          modelName: 'auto',
          modelConfig: { name: 'renamed', label: 'Auto' },
        }),
      ).rejects.toThrow('Model ID cannot be changed');
      expect(twentyConfigService.set).not.toHaveBeenCalled();
    });

    it('should reject an unknown model', async () => {
      const { service } = createService();

      await expect(
        service.updateModelInProvider({
          providerName: 'gateway',
          modelName: 'missing',
          modelConfig: { name: 'missing', label: 'Missing' },
        }),
      ).rejects.toThrow('Model "missing" not found on provider "gateway"');
    });

    it('should reject an invalid config', async () => {
      const { service } = createService();

      await expect(
        service.updateModelInProvider({
          providerName: 'gateway',
          modelName: 'auto',
          modelConfig: { name: 'auto', label: 'Auto', maxOutputTokens: -1 },
        }),
      ).rejects.toThrow('Invalid model configuration');
    });

    it('should require custom AI provider access', async () => {
      const { service } = createService({ hasAccess: false });

      await expect(
        service.updateModelInProvider({
          providerName: 'gateway',
          modelName: 'auto',
          modelConfig: { name: 'auto', label: 'Auto' },
        }),
      ).rejects.toThrow('Custom AI providers require a valid enterprise key');
    });
  });

  describe('getProviderModel', () => {
    it('should return the stored model config', () => {
      const { service } = createService();

      expect(
        service.getProviderModel({
          providerName: 'gateway',
          modelName: 'auto',
        }),
      ).toMatchObject({
        name: 'auto',
        label: 'Auto',
        efforts: ['low', 'high'],
      });
    });
  });
});
