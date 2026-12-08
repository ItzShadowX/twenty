import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { doNotTranslate } from 'twenty-shared/i18n';
import { isDefined } from 'twenty-shared/utils';
import { Section } from 'twenty-ui/components/layout';
import { IconClock, IconInfoCircle, IconShield } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { MOBILE_VIEWPORT, themeCssVariables, useTheme } from 'twenty-ui/theme';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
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

export const isLinkedInFormValid = (
  state: LinkedInChannelFormState,
): boolean => {
  const dailyLimit = parseStrictInteger(state.dailySendLimit);
  const hourlyLimit = parseStrictInteger(state.hourlySendLimit);
  const dailyNewConvLimit = parseStrictInteger(state.dailyNewConversationLimit);
  const pollInterval = parseStrictInteger(state.pollIntervalMinutes);
  const startHour = parseStrictInteger(state.activeHoursStart);
  const endHour = parseStrictInteger(state.activeHoursEnd);

  if (
    dailyLimit === null ||
    dailyLimit < 1 ||
    dailyLimit > 50 ||
    hourlyLimit === null ||
    hourlyLimit < 1 ||
    hourlyLimit > 15 ||
    dailyNewConvLimit === null ||
    dailyNewConvLimit < 1 ||
    dailyNewConvLimit > 25 ||
    pollInterval === null ||
    pollInterval < 5 ||
    pollInterval > 60 ||
    startHour === null ||
    startHour < 0 ||
    startHour > 23 ||
    endHour === null ||
    endHour < 0 ||
    endHour > 23
  ) {
    return false;
  }

  return isLinkedInProxyUrlValid(state.proxyUrl);
};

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

const StyledInlineRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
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
};

export const SettingsWorkspaceLinkedInForm = ({
  value,
  onChange,
  existing,
  disabled = false,
}: SettingsWorkspaceLinkedInFormProps) => {
  const { t } = useLingui();
  const theme = useTheme();
  const isEditing = isDefined(existing);
  const [editingProxy, setEditingProxy] = useState(
    !isEditing || !existing?.hasProxy,
  );

  const updateField = <TKey extends keyof LinkedInChannelFormState>(
    key: TKey,
    fieldValue: LinkedInChannelFormState[TKey],
  ) => {
    onChange({
      ...value,
      [key]: fieldValue,
    });
  };

  return (
    <StyledStack>
      <Section.Root>
        <Section.Header
          title={t`Network & Proxy (Recommended)`}
          description={t`Route requests through a dedicated residential HTTP/HTTPS proxy matching your usual login country to reduce checkpoint triggers.`}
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
                  onClick={() => setEditingProxy(true)}
                >
                  {t`Change proxy`}
                </Button>
                <Button
                  variant="outline"
                  color="danger"
                  size="sm"
                  disabled={disabled}
                  onClick={() => {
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
              <SettingsTextInput
                instanceId="linkedin-proxy-url"
                label={t`HTTP / HTTPS Proxy URL (optional)`}
                type="password"
                placeholder="http://username:password@proxy.example.com:8000"
                value={value.proxyUrl}
                onChange={(nextValue) =>
                  onChange({
                    ...value,
                    proxyUrl: nextValue,
                    clearProxy: false,
                  })
                }
                disabled={disabled}
                fullWidth
              />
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

      <Section.Root>
        <Section.Header
          title={t`Safety Guardrails & Quotas`}
          description={t`Enforces daily, hourly, and new-conversation caps, randomized 60–180s send delays, paced sync requests, exponential error backoff, and automatic pause on security checkpoints.`}
        />
        <StyledStack>
          <StyledFieldsGrid>
            <SettingsTextInput
              instanceId="linkedin-daily-send-limit"
              label={t`Daily total send limit (1–50)`}
              type="number"
              value={value.dailySendLimit}
              onChange={(nextValue) => updateField('dailySendLimit', nextValue)}
              disabled={disabled}
              fullWidth
            />
            <SettingsTextInput
              instanceId="linkedin-hourly-send-limit"
              label={t`Hourly send limit (1–15)`}
              type="number"
              value={value.hourlySendLimit}
              onChange={(nextValue) =>
                updateField('hourlySendLimit', nextValue)
              }
              disabled={disabled}
              fullWidth
            />
            <SettingsTextInput
              instanceId="linkedin-daily-new-conv-limit"
              label={t`Daily new conversations limit (1–25)`}
              type="number"
              value={value.dailyNewConversationLimit}
              onChange={(nextValue) =>
                updateField('dailyNewConversationLimit', nextValue)
              }
              disabled={disabled}
              fullWidth
            />
            <SettingsTextInput
              instanceId="linkedin-poll-interval"
              label={t`Active polling interval in min (5–60)`}
              type="number"
              value={value.pollIntervalMinutes}
              onChange={(nextValue) =>
                updateField('pollIntervalMinutes', nextValue)
              }
              disabled={disabled}
              fullWidth
            />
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
              onChange={(checked) => updateField('activeHoursEnabled', checked)}
            />
          </Card.Root>

          {value.activeHoursEnabled ? (
            <StyledThreeColumnsGrid>
              <SettingsTextInput
                instanceId="linkedin-active-hours-start"
                label={t`Start hour (0–23)`}
                type="number"
                value={value.activeHoursStart}
                onChange={(nextValue) =>
                  updateField('activeHoursStart', nextValue)
                }
                disabled={disabled}
                fullWidth
              />
              <SettingsTextInput
                instanceId="linkedin-active-hours-end"
                label={t`End hour (0–23)`}
                type="number"
                value={value.activeHoursEnd}
                onChange={(nextValue) =>
                  updateField('activeHoursEnd', nextValue)
                }
                disabled={disabled}
                fullWidth
              />
              <SettingsTextInput
                instanceId="linkedin-timezone"
                label={t`Timezone (IANA)`}
                placeholder={doNotTranslate('America/New_York')}
                value={value.timezone}
                onChange={(nextValue) => updateField('timezone', nextValue)}
                disabled={disabled}
                fullWidth
              />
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
    </StyledStack>
  );
};
