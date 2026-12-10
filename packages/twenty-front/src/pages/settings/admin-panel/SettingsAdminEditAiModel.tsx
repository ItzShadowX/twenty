import { useClientConfig } from '@/client-config/hooks/useClientConfig';
import { SettingsAdminAiModelFormFields } from '@/settings/admin-panel/ai/components/SettingsAdminAiModelFormFields';
import { EMPTY_AI_MODEL_FORM_VALUES } from '@/settings/admin-panel/ai/constants/EmptyAiModelFormValues';
import { UPDATE_MODEL_IN_PROVIDER } from '@/settings/admin-panel/ai/graphql/mutations/updateModelInProvider';
import { GET_ADMIN_AI_MODELS } from '@/settings/admin-panel/ai/graphql/queries/getAdminAiModels';
import { GET_AI_PROVIDER_MODEL } from '@/settings/admin-panel/ai/graphql/queries/getAiProviderModel';
import { GET_AI_PROVIDERS } from '@/settings/admin-panel/ai/graphql/queries/getAiProviders';
import { useCustomAiProviderAccess } from '@/settings/admin-panel/ai/hooks/useCustomAiProviderAccess';
import { type AiModelFormValues } from '@/settings/admin-panel/ai/types/AiModelFormValues';
import { type GetAiProvidersResult } from '@/settings/admin-panel/ai/types/GetAiProvidersResult';
import { type StoredAiModelConfig } from '@/settings/admin-panel/ai/types/StoredAiModelConfig';
import { buildAiModelConfigFromFormValues } from '@/settings/admin-panel/ai/utils/buildAiModelConfigFromFormValues';
import { getAiModelFormValuesFromConfig } from '@/settings/admin-panel/ai/utils/getAiModelFormValuesFromConfig';
import { validateAiModelFormValues } from '@/settings/admin-panel/ai/utils/validateAiModelFormValues';
import { useApolloAdminClient } from '@/settings/admin-panel/apollo/hooks/useApolloAdminClient';
import { SETTINGS_ADMIN_PAGE } from '@/settings/admin-panel/constants/SettingsAdminPage';
import { SaveAndCancelButtons } from '@/settings/components/SaveAndCancelButtons/SaveAndCancelButtons';
import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsSkeletonLoader } from '@/settings/components/SettingsSkeletonLoader';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { OrganizationAdornment } from '@/settings/enterprise/components/OrganizationAdornment';
import { TextInput } from '@/ui/input/components/TextInput';
import { useMutation, useQuery } from '@apollo/client/react';
import { useLingui } from '@lingui/react/macro';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { InlineBanner, useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';

export const SettingsAdminEditAiModel = () => {
  const { providerName, modelName } = useParams<{
    providerName: string;
    modelName: string;
  }>();
  const apolloAdminClient = useApolloAdminClient();
  const navigate = useNavigate();
  const { t } = useLingui();
  const { enqueueToast } = useToast();
  const { refetch: refetchClientConfig } = useClientConfig();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const {
    hasAccess: hasCustomAiProviderAccess,
    gateDescription: customAiProviderGateDescription,
    tooltipContent: customAiProviderTooltipContent,
  } = useCustomAiProviderAccess();

  const { data: providersData } = useQuery<GetAiProvidersResult>(
    GET_AI_PROVIDERS,
    { client: apolloAdminClient },
  );

  const {
    data: modelData,
    loading: isLoadingModel,
    error: modelError,
  } = useQuery<{
    getAiProviderModel: StoredAiModelConfig;
  }>(GET_AI_PROVIDER_MODEL, {
    client: apolloAdminClient,
    variables: { providerName, modelName },
    skip: !providerName || !modelName,
    fetchPolicy: 'network-only',
  });

  const [updateModelInProvider] = useMutation(UPDATE_MODEL_IN_PROVIDER, {
    client: apolloAdminClient,
  });

  const storedConfig = modelData?.getAiProviderModel;

  const storedFormValues = useMemo(
    () =>
      isDefined(storedConfig)
        ? getAiModelFormValuesFromConfig(storedConfig)
        : undefined,
    [storedConfig],
  );

  const form = useForm<AiModelFormValues>({
    mode: 'onSubmit',
    defaultValues: EMPTY_AI_MODEL_FORM_VALUES,
    values: storedFormValues,
  });

  const provider =
    providerName && providersData?.getAiProviders
      ? providersData.getAiProviders[providerName]
      : undefined;

  const providerDetailPath = providerName
    ? getSettingsPath(SettingsPath.AdminPanelAiProviderDetail, {
        providerName,
      })
    : getSettingsPath(SettingsPath.AdminPanel);

  const handleSave = async () => {
    if (
      !providerName ||
      !modelName ||
      !isDefined(storedConfig) ||
      isSubmitting ||
      !hasCustomAiProviderAccess
    ) {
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

    setIsSubmitting(true);

    try {
      await updateModelInProvider({
        variables: {
          providerName,
          modelName,
          modelConfig: buildAiModelConfigFromFormValues(values, storedConfig),
        },
        refetchQueries: [
          { query: GET_AI_PROVIDERS },
          { query: GET_ADMIN_AI_MODELS },
        ],
      });
    } catch {
      enqueueToast({ status: 'error', children: t`Failed to update model` });
      setIsSubmitting(false);

      return;
    }

    // The model is already saved; a stale client config only lasts until the next load
    await refetchClientConfig().catch(() => undefined);

    setIsSubmitting(false);
    enqueueToast({
      status: 'success',
      children: t`Model "${values.label.trim()}" updated`,
    });
    navigate(providerDetailPath);
  };

  if (isLoadingModel) {
    return <SettingsSkeletonLoader />;
  }

  const modelLabel = storedConfig?.label ?? modelName ?? '';

  return (
    <form onSubmit={form.handleSubmit(handleSave)}>
      <SettingsPageLayout
        title={modelLabel}
        links={[
          {
            children: t(SETTINGS_ADMIN_PAGE.label),
            href: getSettingsPath(SettingsPath.AdminPanel),
          },
          {
            children: provider?.label ?? providerName ?? '',
            href: providerDetailPath,
          },
          { children: modelLabel },
        ]}
        actionButton={
          <SaveAndCancelButtons
            onCancel={() => navigate(providerDetailPath)}
            isSaveDisabled={
              isSubmitting ||
              !hasCustomAiProviderAccess ||
              !isDefined(storedConfig)
            }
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

          {isDefined(modelError) ? (
            <InlineBanner layout="compact" status="error">
              {t`Could not load this model: ${modelError.message}`}
            </InlineBanner>
          ) : !isDefined(storedConfig) ? (
            <InlineBanner layout="compact" status="error">
              {t`This model could not be found on the provider.`}
            </InlineBanner>
          ) : (
            <>
              <Section.Root>
                <Section.Header
                  title={t`Model ID`}
                  description={t`The model identifier used by the provider API. It cannot be changed after creation.`}
                  actions={
                    <OrganizationAdornment
                      tooltipContent={customAiProviderTooltipContent}
                    />
                  }
                />
                <TextInput value={storedConfig.name} disabled fullWidth />
              </Section.Root>

              <SettingsAdminAiModelFormFields control={form.control} />
            </>
          )}
        </SettingsPageContainer>
      </SettingsPageLayout>
    </form>
  );
};
