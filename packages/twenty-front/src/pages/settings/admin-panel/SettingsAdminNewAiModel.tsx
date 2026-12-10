import { ADD_MODEL_TO_PROVIDER } from '@/settings/admin-panel/ai/graphql/mutations/addModelToProvider';
import { GET_ADMIN_AI_MODELS } from '@/settings/admin-panel/ai/graphql/queries/getAdminAiModels';
import { GET_AI_PROVIDERS } from '@/settings/admin-panel/ai/graphql/queries/getAiProviders';
import { GET_MODELS_DEV_SUGGESTIONS } from '@/settings/admin-panel/ai/graphql/queries/getModelsDevSuggestions';
import { SettingsAdminAiModelFormFields } from '@/settings/admin-panel/ai/components/SettingsAdminAiModelFormFields';
import { EMPTY_AI_MODEL_FORM_VALUES } from '@/settings/admin-panel/ai/constants/EmptyAiModelFormValues';
import { useCustomAiProviderAccess } from '@/settings/admin-panel/ai/hooks/useCustomAiProviderAccess';
import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { type GetAiProvidersResult } from '@/settings/admin-panel/ai/types/GetAiProvidersResult';
import { buildAiModelConfigFromFormValues } from '@/settings/admin-panel/ai/utils/buildAiModelConfigFromFormValues';
import { validateAiModelFormValues } from '@/settings/admin-panel/ai/utils/validateAiModelFormValues';
import { useApolloAdminClient } from '@/settings/admin-panel/apollo/hooks/useApolloAdminClient';
import { SETTINGS_ADMIN_PAGE } from '@/settings/admin-panel/constants/SettingsAdminPage';
import { SaveAndCancelButtons } from '@/settings/components/SaveAndCancelButtons/SaveAndCancelButtons';
import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { Select } from '@/ui/input/components/Select';
import { TextInput } from '@/ui/input/components/TextInput';
import { useMutation, useQuery } from '@apollo/client/react';
import { Trans, useLingui } from '@lingui/react/macro';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { InlineBanner, useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import { IconPlus } from 'twenty-ui/icon';
import { OrganizationAdornment } from '@/settings/enterprise/components/OrganizationAdornment';

type ModelSuggestion = {
  modelId: string;
  name: string;
  inputCostPerMillionTokens: number;
  outputCostPerMillionTokens: number;
  cachedInputCostPerMillionTokens?: number;
  cacheCreationCostPerMillionTokens?: number;
  contextWindowTokens: number;
  maxOutputTokens: number;
  modalities: string[];
  supportsReasoning: boolean;
};

export const SettingsAdminNewAiModel = () => {
  const { providerName } = useParams<{ providerName: string }>();
  const apolloAdminClient = useApolloAdminClient();
  const navigate = useNavigate();
  const { t } = useLingui();
  const { enqueueToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCustomModelId, setIsCustomModelId] = useState(false);
  const {
    hasAccess: hasCustomAiProviderAccess,
    gateDescription: customAiProviderGateDescription,
    tooltipContent: customAiProviderTooltipContent,
  } = useCustomAiProviderAccess();

  const { data: providersData } = useQuery<GetAiProvidersResult>(
    GET_AI_PROVIDERS,
    {
      client: apolloAdminClient,
    },
  );

  const provider =
    providerName && providersData?.getAiProviders
      ? providersData.getAiProviders[providerName]
      : undefined;

  const modelsDevName = provider?.name;

  const { data: suggestionsData } = useQuery<{
    getModelsDevSuggestions: ModelSuggestion[];
  }>(GET_MODELS_DEV_SUGGESTIONS, {
    client: apolloAdminClient,
    variables: { providerType: modelsDevName ?? '' },
    skip: !modelsDevName,
  });

  const suggestions = useMemo(
    () => suggestionsData?.getModelsDevSuggestions ?? [],
    [suggestionsData?.getModelsDevSuggestions],
  );

  const suggestionsByModelId = useMemo(() => {
    const map = new Map<string, ModelSuggestion>();

    for (const suggestion of suggestions) {
      map.set(suggestion.modelId, suggestion);
    }

    return map;
  }, [suggestions]);

  const modelIdOptions = suggestions.map((suggestion) => ({
    value: suggestion.modelId,
    label: `${suggestion.name} (${suggestion.modelId})`,
  }));

  const [addModelToProvider] = useMutation(ADD_MODEL_TO_PROVIDER, {
    client: apolloAdminClient,
  });

  const form = useForm<AiModelFormValues>({
    mode: 'onSubmit',
    defaultValues: EMPTY_AI_MODEL_FORM_VALUES,
  });

  const providerDetailPath = providerName
    ? getSettingsPath(SettingsPath.AdminPanelAiProviderDetail, {
        providerName,
      })
    : getSettingsPath(SettingsPath.AdminPanel);

  const handleModelIdSelected = (modelId: string) => {
    form.setValue('name', modelId);
    const suggestion = suggestionsByModelId.get(modelId);

    if (isDefined(suggestion)) {
      form.setValue('label', suggestion.name);
      form.setValue(
        'inputCostPerMillionTokens',
        String(suggestion.inputCostPerMillionTokens),
      );
      form.setValue(
        'outputCostPerMillionTokens',
        String(suggestion.outputCostPerMillionTokens),
      );
      form.setValue(
        'cachedInputCostPerMillionTokens',
        isDefined(suggestion.cachedInputCostPerMillionTokens)
          ? String(suggestion.cachedInputCostPerMillionTokens)
          : '',
      );
      form.setValue(
        'cacheCreationCostPerMillionTokens',
        isDefined(suggestion.cacheCreationCostPerMillionTokens)
          ? String(suggestion.cacheCreationCostPerMillionTokens)
          : '',
      );
      form.setValue(
        'contextWindowTokens',
        suggestion.contextWindowTokens > 0
          ? String(suggestion.contextWindowTokens)
          : '',
      );
      form.setValue(
        'maxOutputTokens',
        suggestion.maxOutputTokens > 0
          ? String(suggestion.maxOutputTokens)
          : '',
      );
      form.setValue('modalities', suggestion.modalities ?? []);
      form.setValue('supportsReasoning', suggestion.supportsReasoning);
    }
  };

  const handleSave = async () => {
    if (!providerName || isSubmitting || !hasCustomAiProviderAccess) {
      return;
    }

    const values = form.getValues();
    const validationError = validateAiModelFormValues(values);

    if (isDefined(validationError)) {
      form.setError(validationError.field, {
        type: 'manual',
        message: validationError.message,
      });

      return;
    }

    const modelConfig = buildAiModelConfigFromFormValues(values);

    setIsSubmitting(true);

    try {
      await addModelToProvider({
        variables: {
          providerName,
          modelConfig,
        },
        refetchQueries: [
          { query: GET_AI_PROVIDERS },
          { query: GET_ADMIN_AI_MODELS },
        ],
      });

      enqueueToast({
        status: 'success',
        children: t`Model "${values.label.trim()}" added`,
      });
      navigate(providerDetailPath);
    } catch {
      enqueueToast({ status: 'error', children: t`Failed to add model` });
    } finally {
      setIsSubmitting(false);
    }
  };

  const hasSuggestions = modelIdOptions.length > 0;
  const showModelSelect = hasSuggestions && !isCustomModelId;

  return (
    <form onSubmit={form.handleSubmit(handleSave)}>
      <SettingsPageLayout
        title={t`New Model`}
        links={[
          {
            children: t(SETTINGS_ADMIN_PAGE.label),
            href: getSettingsPath(SettingsPath.AdminPanel),
          },
          {
            children: provider?.label ?? providerName ?? '',
            href: providerDetailPath,
          },
          { children: <Trans>New Model</Trans> },
        ]}
        actionButton={
          <SaveAndCancelButtons
            onCancel={() => navigate(providerDetailPath)}
            isSaveDisabled={isSubmitting || !hasCustomAiProviderAccess}
          />
        }
      >
        <SettingsPageContainer>
          {!hasCustomAiProviderAccess && (
            <InlineBanner
              layout="compact"
              status="error"
              action={
                <InlineBanner.Action
                  href={getSettingsPath(SettingsPath.AdminPanelOrganization)}
                  nativeButton={false}
                  role="link"
                  render={
                    <Link
                      to={getSettingsPath(SettingsPath.AdminPanelOrganization)}
                    />
                  }
                >{t`Activate`}</InlineBanner.Action>
              }
            >
              {customAiProviderGateDescription}
            </InlineBanner>
          )}

          <Section.Root>
            <Section.Header
              title={t`Model ID`}
              description={
                showModelSelect
                  ? t`Select a known model or add a custom one`
                  : t`The model identifier used by the provider API`
              }
              actions={
                <OrganizationAdornment
                  tooltipContent={customAiProviderTooltipContent}
                />
              }
            />
            {showModelSelect ? (
              <Controller
                name="name"
                control={form.control}
                render={({ field: { value } }) => (
                  <Select
                    dropdownId="ai-model-id-select"
                    value={value || undefined}
                    onChange={handleModelIdSelected}
                    options={modelIdOptions}
                    withSearchInput
                    fullWidth
                    callToActionButton={{
                      text: t`Custom model ID`,
                      onClick: () => setIsCustomModelId(true),
                      Icon: IconPlus,
                    }}
                  />
                )}
              />
            ) : (
              <Controller
                name="name"
                control={form.control}
                render={({
                  field: { onChange, value },
                  fieldState: { error },
                }) => (
                  <TextInput
                    value={value}
                    onChange={onChange}
                    placeholder={t`e.g. gpt-4o`}
                    fullWidth
                    error={error?.message}
                  />
                )}
              />
            )}
          </Section.Root>

          <SettingsAdminAiModelFormFields control={form.control} />
        </SettingsPageContainer>
      </SettingsPageLayout>
    </form>
  );
};
