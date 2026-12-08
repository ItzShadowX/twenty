import { styled } from '@linaria/react';
import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { doNotTranslate } from 'twenty-shared/i18n';
import { isDefined } from 'twenty-shared/utils';
import { Callout } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import {
  IconCheck,
  IconClock,
  IconInfoCircle,
  IconPlug,
  IconShield,
} from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { MOBILE_VIEWPORT, themeCssVariables, useTheme } from 'twenty-ui/theme';

import { useTestLinkedInProxy } from '@/settings/accounts/hooks/useTestLinkedInProxy';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { type TestLinkedInProxyResult } from '@/settings/accounts/types/LinkedInLoginSession';
import { SettingsOptionCardContentSwitch } from '@/settings/components/SettingsOptions/SettingsOptionCardContentSwitch';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';

const getBrowserTimezone = (): string => {
  try {
    return (
      Intl.DateTimeFormat().resolvedOptions().timeZone || doNotTranslate('UTC')
    );
  } catch {
    return doNotTranslate('UTC');
  }
};

export type LinkedInChannelFormState = {
  proxyUrl: string;
  clearProxy: boolean;
  dailySendLimit: string;
  hourlySendLimit: string;
  dailyNewConversationLimit: string;
  isWarmupEnabled: boolean;
  pollIntervalMinutes: string;
  activeHoursEnabled: boolean;
  activeHoursStart: string;
  activeHoursEnd: string;
  timezone: string;
};

export type LinkedInFormValidationErrors = Partial<
  Record<
    | 'proxyUrl'
    | 'dailySendLimit'
    | 'hourlySendLimit'
    | 'dailyNewConversationLimit'
    | 'pollIntervalMinutes'
    | 'activeHoursStart'
    | 'activeHoursEnd'
    | 'timezone',
    MessageDescriptor
  >
>;

export const createInitialLinkedInFormState = (
  existing?: LinkedInChannel | null,
): LinkedInChannelFormState => ({
  proxyUrl: '',
  clearProxy: false,
  dailySendLimit: String(existing?.dailySendLimit ?? 25),
  hourlySendLimit: String(existing?.hourlySendLimit ?? 6),
  dailyNewConversationLimit: String(existing?.dailyNewConversationLimit ?? 10),
  isWarmupEnabled: existing?.isWarmupEnabled ?? true,
  pollIntervalMinutes: String(existing?.pollIntervalMinutes ?? 8),
  activeHoursEnabled: existing?.activeHoursEnabled ?? true,
  activeHoursStart: String(existing?.activeHoursStart ?? 8),
  activeHoursEnd: String(existing?.activeHoursEnd ?? 20),
  timezone: existing?.timezone ?? getBrowserTimezone(),
});

const parseStrictInteger = (raw: string): number | null => {
  const trimmed = raw.trim();

  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const parsed = Number.parseInt(trimmed, 10);

  return Number.isSafeInteger(parsed) ? parsed : null;
};

export const isLinkedInProxyUrlValid = (proxyUrl: string): boolean => {
  const trimmedProxy = proxyUrl.trim();

  if (!isNonEmptyString(trimmedProxy)) {
    return true;
  }

  try {
    const parsed = new URL(trimmedProxy);

    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      isNonEmptyString(parsed.hostname)
    );
  } catch {
    return false;
  }
};

export const isLinkedInTimezoneValid = (timezone: string): boolean => {
  const trimmed = timezone.trim();

  if (!isNonEmptyString(trimmed)) {
    return false;
  }

  try {
    Intl.DateTimeFormat(doNotTranslate('en-US'), { timeZone: trimmed });

    return true;
  } catch {
    return false;
  }
};

export const getLinkedInFormValidationErrors = (
  state: LinkedInChannelFormState,
): LinkedInFormValidationErrors => {
  const errors: LinkedInFormValidationErrors = {};

  if (!isLinkedInProxyUrlValid(state.proxyUrl)) {
    errors.proxyUrl = msg`Use a valid http:// or https:// proxy URL (e.g. http://user:pass@host:8000).`;
  }

  const dailyLimit = parseStrictInteger(state.dailySendLimit);

  if (dailyLimit === null || dailyLimit < 1 || dailyLimit > 50) {
    errors.dailySendLimit = msg`Enter a whole number between 1 and 50.`;
  }

  const hourlyLimit = parseStrictInteger(state.hourlySendLimit);

  if (hourlyLimit === null || hourlyLimit < 1 || hourlyLimit > 15) {
    errors.hourlySendLimit = msg`Enter a whole number between 1 and 15.`;
  }

  const dailyNewConvLimit = parseStrictInteger(state.dailyNewConversationLimit);

  if (
    dailyNewConvLimit === null ||
    dailyNewConvLimit < 1 ||
    dailyNewConvLimit > 25
  ) {
    errors.dailyNewConversationLimit = msg`Enter a whole number between 1 and 25.`;
  }

  const pollInterval = parseStrictInteger(state.pollIntervalMinutes);

  if (pollInterval === null || pollInterval < 5 || pollInterval > 60) {
    errors.pollIntervalMinutes = msg`Enter a whole number between 5 and 60.`;
  }

  if (state.activeHoursEnabled) {
    const startHour = parseStrictInteger(state.activeHoursStart);

    if (startHour === null || startHour < 0 || startHour > 23) {
      errors.activeHoursStart = msg`Enter an hour between 0 and 23.`;
    }

    const endHour = parseStrictInteger(state.activeHoursEnd);

    if (endHour === null || endHour < 0 || endHour > 23) {
      errors.activeHoursEnd = msg`Enter an hour between 0 and 23.`;
    }

    if (!isLinkedInTimezoneValid(state.timezone)) {
      errors.timezone = msg`Enter a valid IANA timezone (e.g. America/New_York or UTC).`;
    }
  }

  return errors;
};

export const isLinkedInFormValid = (state: LinkedInChannelFormState): boolean =>
  Object.keys(getLinkedInFormValidationErrors(state)).length === 0;

export const areLinkedInFormStatesEqual = (
  left: LinkedInChannelFormState,
  right: LinkedInChannelFormState,
): boolean =>
  left.proxyUrl.trim() === right.proxyUrl.trim() &&
  left.clearProxy === right.clearProxy &&
  left.dailySendLimit.trim() === right.dailySendLimit.trim() &&
  left.hourlySendLimit.trim() === right.hourlySendLimit.trim() &&
  left.dailyNewConversationLimit.trim() ===
    right.dailyNewConversationLimit.trim() &&
  left.isWarmupEnabled === right.isWarmupEnabled &&
  left.pollIntervalMinutes.trim() === right.pollIntervalMinutes.trim() &&
  left.activeHoursEnabled === right.activeHoursEnabled &&
  left.activeHoursStart.trim() === right.activeHoursStart.trim() &&
  left.activeHoursEnd.trim() === right.activeHoursEnd.trim() &&
  left.timezone.trim() === right.timezone.trim();

const StyledFieldsGrid = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[3]};
  grid-template-columns: 1fr 1fr;

  @media (max-width: ${MOBILE_VIEWPORT}px) {
    grid-template-columns: 1fr;
  }
`;

const StyledThreeColumnsGrid = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[3]};
  grid-template-columns: 1fr 1fr 1.5fr;

  @media (max-width: ${MOBILE_VIEWPORT}px) {
    grid-template-columns: 1fr;
  }
`;

const StyledStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
`;

const StyledFieldGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledFieldError = styled.div`
  color: ${themeCssVariables.font.color.danger};
  font-size: ${themeCssVariables.font.size.xs};
  line-height: 1.4;
`;

const StyledInlineRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledProxyInputRow = styled.div`
  align-items: flex-end;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};

  @media (max-width: ${MOBILE_VIEWPORT}px) {
    align-items: stretch;
    flex-direction: column;
  }
`;

const StyledProxyInputSlot = styled.div`
  flex: 1;
  min-width: 0;
`;

const StyledHintText = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
`;

const StyledWarningBox = styled.div`
  align-items: flex-start;
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  font-size: ${themeCssVariables.font.size.xs};
  gap: ${themeCssVariables.spacing[2]};
  line-height: 1.5;
  padding: ${themeCssVariables.spacing[3]};
`;

type SettingsWorkspaceLinkedInFormProps = {
  value: LinkedInChannelFormState;
  onChange: (next: LinkedInChannelFormState) => void;
  existing?: LinkedInChannel | null;
  disabled?: boolean;
  sections?: 'all' | 'proxy' | 'guardrails';
  proxySectionId?: string;
};

export const SettingsWorkspaceLinkedInForm = ({
  value,
  onChange,
  existing,
  disabled = false,
  sections = 'all',
  proxySectionId,
}: SettingsWorkspaceLinkedInFormProps) => {
  const { i18n, t } = useLingui();
  const theme = useTheme();
  const { testLinkedInProxy, loading: testingProxy } = useTestLinkedInProxy();
  const isEditing = isDefined(existing);
  const [editingProxy, setEditingProxy] = useState(
    !isEditing || !existing?.hasProxy,
  );
  const [proxyTestResult, setProxyTestResult] =
    useState<TestLinkedInProxyResult | null>(null);

  const errors = getLinkedInFormValidationErrors(value);
  const proxyUrlError = isDefined(errors.proxyUrl)
    ? i18n._(errors.proxyUrl)
    : undefined;
  const dailySendLimitError = isDefined(errors.dailySendLimit)
    ? i18n._(errors.dailySendLimit)
    : undefined;
  const hourlySendLimitError = isDefined(errors.hourlySendLimit)
    ? i18n._(errors.hourlySendLimit)
    : undefined;
  const dailyNewConversationLimitError = isDefined(
    errors.dailyNewConversationLimit,
  )
    ? i18n._(errors.dailyNewConversationLimit)
    : undefined;
  const pollIntervalMinutesError = isDefined(errors.pollIntervalMinutes)
    ? i18n._(errors.pollIntervalMinutes)
    : undefined;
  const activeHoursStartError = isDefined(errors.activeHoursStart)
    ? i18n._(errors.activeHoursStart)
    : undefined;
  const activeHoursEndError = isDefined(errors.activeHoursEnd)
    ? i18n._(errors.activeHoursEnd)
    : undefined;
  const timezoneError = isDefined(errors.timezone)
    ? i18n._(errors.timezone)
    : undefined;
  const trimmedProxyUrl = value.proxyUrl.trim();
  const canTestProxy =
    isNonEmptyString(trimmedProxyUrl) &&
    !isDefined(errors.proxyUrl) &&
    !disabled &&
    !testingProxy;

  const updateField = <TKey extends keyof LinkedInChannelFormState>(
    key: TKey,
    fieldValue: LinkedInChannelFormState[TKey],
  ) => {
    onChange({
      ...value,
      [key]: fieldValue,
    });
  };

  const handleTestProxy = async () => {
    if (!canTestProxy) {
      return;
    }

    const result = await testLinkedInProxy(trimmedProxyUrl);

    setProxyTestResult(result);
  };

  const showProxySection = sections === 'all' || sections === 'proxy';
  const showGuardrailsSection = sections === 'all' || sections === 'guardrails';

  return (
    <StyledStack>
      {showProxySection ? (
        <Section.Root id={proxySectionId}>
          <Section.Header
            title={t`Network & Proxy (Recommended)`}
            description={t`Route login and messaging through a dedicated residential HTTP/HTTPS proxy matching your usual country so LinkedIn never sees your server's VPS IP.`}
          />
          <StyledStack>
            {isEditing &&
            existing?.hasProxy &&
            !editingProxy &&
            !value.clearProxy ? (
              <StyledInlineRow>
                <StyledHintText>
                  {t`Active proxy: ${existing.proxyHostDisplay ?? 'Configured'}`}
                </StyledHintText>
                <StyledInlineRow>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={disabled}
                    onClick={() => {
                      setProxyTestResult(null);
                      setEditingProxy(true);
                    }}
                  >
                    {t`Change proxy`}
                  </Button>
                  <Button
                    variant="outline"
                    color="danger"
                    size="sm"
                    disabled={disabled}
                    onClick={() => {
                      setProxyTestResult(null);
                      onChange({
                        ...value,
                        proxyUrl: '',
                        clearProxy: true,
                      });
                    }}
                  >
                    {t`Remove proxy`}
                  </Button>
                </StyledInlineRow>
              </StyledInlineRow>
            ) : isEditing && existing?.hasProxy && value.clearProxy ? (
              <StyledInlineRow>
                <StyledHintText>
                  {t`Proxy will be removed when you save changes.`}
                </StyledHintText>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
                    setEditingProxy(false);
                    setProxyTestResult(null);
                    onChange({
                      ...value,
                      clearProxy: false,
                    });
                  }}
                >
                  {t`Keep proxy`}
                </Button>
              </StyledInlineRow>
            ) : (
              <StyledStack>
                <StyledFieldGroup>
                  <StyledProxyInputRow>
                    <StyledProxyInputSlot>
                      <SettingsTextInput
                        instanceId="linkedin-proxy-url"
                        dataTestId="linkedin-proxy-url-input"
                        label={t`HTTP / HTTPS Proxy URL`}
                        type="password"
                        placeholder="http://username:password@proxy.example.com:8000"
                        value={value.proxyUrl}
                        error={proxyUrlError}
                        noErrorHelper
                        onChange={(nextValue) => {
                          setProxyTestResult(null);
                          onChange({
                            ...value,
                            proxyUrl: nextValue,
                            clearProxy: false,
                          });
                        }}
                        disabled={disabled}
                        fullWidth
                      />
                    </StyledProxyInputSlot>
                    <Button
                      startIcon={
                        proxyTestResult?.ok ? <IconCheck /> : <IconPlug />
                      }
                      variant="outline"
                      size="md"
                      loading={testingProxy}
                      disabled={!canTestProxy}
                      onClick={handleTestProxy}
                    >
                      {t`Test proxy`}
                    </Button>
                  </StyledProxyInputRow>
                  {isDefined(proxyUrlError) ? (
                    <StyledFieldError>{proxyUrlError}</StyledFieldError>
                  ) : null}
                </StyledFieldGroup>

                {isDefined(proxyTestResult) ? (
                  proxyTestResult.ok ? (
                    <Callout
                      status="success"
                      title={
                        isNonEmptyString(proxyTestResult.country)
                          ? t`Proxy reachable: ${proxyTestResult.country} (${proxyTestResult.ip ?? ''})`
                          : t`Proxy reachable (${proxyTestResult.ip ?? ''})`
                      }
                      description={
                        isNonEmptyString(proxyTestResult.proxyHostDisplay)
                          ? t`Verified via ${proxyTestResult.proxyHostDisplay}. Ready for LinkedIn sign-in.`
                          : undefined
                      }
                    />
                  ) : (
                    <Callout
                      status="error"
                      title={t`Proxy connection failed`}
                      description={
                        proxyTestResult.errorMessage ??
                        t`Could not connect through this proxy. Check the host, port, and credentials.`
                      }
                    />
                  )
                ) : null}

                {isEditing && existing?.hasProxy && editingProxy ? (
                  <StyledInlineRow>
                    <StyledHintText>
                      {t`Leave blank or cancel to keep your existing proxy.`}
                    </StyledHintText>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={disabled}
                      onClick={() => {
                        setEditingProxy(false);
                        setProxyTestResult(null);
                        onChange({
                          ...value,
                          proxyUrl: '',
                          clearProxy: false,
                        });
                      }}
                    >
                      {t`Cancel`}
                    </Button>
                  </StyledInlineRow>
                ) : null}
              </StyledStack>
            )}
          </StyledStack>
        </Section.Root>
      ) : null}

      {showGuardrailsSection ? (
        <Section.Root>
          <Section.Header
            title={t`Safety Guardrails & Quotas`}
            description={t`Enforces daily, hourly, and new-conversation caps, randomized 60–180s send delays, paced sync requests, exponential error backoff, and automatic pause on security checkpoints.`}
          />
          <StyledStack>
            <StyledFieldsGrid>
              <StyledFieldGroup>
                <SettingsTextInput
                  instanceId="linkedin-daily-send-limit"
                  label={t`Daily total send limit (1–50)`}
                  type="number"
                  value={value.dailySendLimit}
                  error={dailySendLimitError}
                  noErrorHelper
                  onChange={(nextValue) =>
                    updateField('dailySendLimit', nextValue)
                  }
                  disabled={disabled}
                  fullWidth
                />
                {isDefined(dailySendLimitError) ? (
                  <StyledFieldError>{dailySendLimitError}</StyledFieldError>
                ) : null}
              </StyledFieldGroup>

              <StyledFieldGroup>
                <SettingsTextInput
                  instanceId="linkedin-hourly-send-limit"
                  label={t`Hourly send limit (1–15)`}
                  type="number"
                  value={value.hourlySendLimit}
                  error={hourlySendLimitError}
                  noErrorHelper
                  onChange={(nextValue) =>
                    updateField('hourlySendLimit', nextValue)
                  }
                  disabled={disabled}
                  fullWidth
                />
                {isDefined(hourlySendLimitError) ? (
                  <StyledFieldError>{hourlySendLimitError}</StyledFieldError>
                ) : null}
              </StyledFieldGroup>

              <StyledFieldGroup>
                <SettingsTextInput
                  instanceId="linkedin-daily-new-conv-limit"
                  label={t`Daily new conversations limit (1–25)`}
                  type="number"
                  value={value.dailyNewConversationLimit}
                  error={dailyNewConversationLimitError}
                  noErrorHelper
                  onChange={(nextValue) =>
                    updateField('dailyNewConversationLimit', nextValue)
                  }
                  disabled={disabled}
                  fullWidth
                />
                {isDefined(dailyNewConversationLimitError) ? (
                  <StyledFieldError>
                    {dailyNewConversationLimitError}
                  </StyledFieldError>
                ) : null}
              </StyledFieldGroup>

              <StyledFieldGroup>
                <SettingsTextInput
                  instanceId="linkedin-poll-interval"
                  label={t`Active polling interval in min (5–60)`}
                  type="number"
                  value={value.pollIntervalMinutes}
                  error={pollIntervalMinutesError}
                  noErrorHelper
                  onChange={(nextValue) =>
                    updateField('pollIntervalMinutes', nextValue)
                  }
                  disabled={disabled}
                  fullWidth
                />
                {isDefined(pollIntervalMinutesError) ? (
                  <StyledFieldError>
                    {pollIntervalMinutesError}
                  </StyledFieldError>
                ) : null}
              </StyledFieldGroup>
            </StyledFieldsGrid>

            <Card.Root>
              <SettingsOptionCardContentSwitch
                Icon={IconShield}
                title={t`New-account warm-up ramp`}
                description={t`Gradually ramps newly connected accounts from 8 messages/day (days 1–3) to 15/day (days 4–7) before unlocking the full daily cap.`}
                checked={value.isWarmupEnabled}
                disabled={disabled}
                onChange={(checked) => updateField('isWarmupEnabled', checked)}
                divider
              />
              <SettingsOptionCardContentSwitch
                Icon={IconClock}
                title={t`Active hours polling schedule`}
                description={t`Slows background polling to once per hour outside your business hours to cut unnecessary overnight traffic.`}
                checked={value.activeHoursEnabled}
                disabled={disabled}
                onChange={(checked) =>
                  updateField('activeHoursEnabled', checked)
                }
              />
            </Card.Root>

            {value.activeHoursEnabled ? (
              <StyledThreeColumnsGrid>
                <StyledFieldGroup>
                  <SettingsTextInput
                    instanceId="linkedin-active-hours-start"
                    label={t`Start hour (0–23)`}
                    type="number"
                    value={value.activeHoursStart}
                    error={activeHoursStartError}
                    noErrorHelper
                    onChange={(nextValue) =>
                      updateField('activeHoursStart', nextValue)
                    }
                    disabled={disabled}
                    fullWidth
                  />
                  {isDefined(activeHoursStartError) ? (
                    <StyledFieldError>{activeHoursStartError}</StyledFieldError>
                  ) : null}
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <SettingsTextInput
                    instanceId="linkedin-active-hours-end"
                    label={t`End hour (0–23)`}
                    type="number"
                    value={value.activeHoursEnd}
                    error={activeHoursEndError}
                    noErrorHelper
                    onChange={(nextValue) =>
                      updateField('activeHoursEnd', nextValue)
                    }
                    disabled={disabled}
                    fullWidth
                  />
                  {isDefined(activeHoursEndError) ? (
                    <StyledFieldError>{activeHoursEndError}</StyledFieldError>
                  ) : null}
                </StyledFieldGroup>

                <StyledFieldGroup>
                  <SettingsTextInput
                    instanceId="linkedin-timezone"
                    label={t`Timezone (IANA)`}
                    placeholder={doNotTranslate('America/New_York')}
                    value={value.timezone}
                    error={timezoneError}
                    noErrorHelper
                    onChange={(nextValue) => updateField('timezone', nextValue)}
                    disabled={disabled}
                    fullWidth
                  />
                  {isDefined(timezoneError) ? (
                    <StyledFieldError>{timezoneError}</StyledFieldError>
                  ) : null}
                </StyledFieldGroup>
              </StyledThreeColumnsGrid>
            ) : null}

            <StyledWarningBox>
              <IconInfoCircle
                size={theme.icon.size.md}
                stroke={theme.icon.stroke.sm}
              />
              <span>
                {t`Keep daily sends conservative (15–25/day), avoid running multiple LinkedIn tools on the same account, and use a dedicated residential proxy matching your normal region.`}
              </span>
            </StyledWarningBox>
          </StyledStack>
        </Section.Root>
      ) : null}
    </StyledStack>
  );
};
