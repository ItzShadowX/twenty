import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { Section } from 'twenty-ui/components/layout';
import { IconInfoCircle } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { MOBILE_VIEWPORT, themeCssVariables, useTheme } from 'twenty-ui/theme';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';

export type LinkedInChannelFormState = {
  proxyUrl: string;
  clearProxy: boolean;
  dailySendLimit: string;
  pollIntervalMinutes: string;
};

export const createInitialLinkedInFormState = (
  existing?: LinkedInChannel | null,
): LinkedInChannelFormState => ({
  proxyUrl: '',
  clearProxy: false,
  dailySendLimit: String(existing?.dailySendLimit ?? 25),
  pollIntervalMinutes: String(existing?.pollIntervalMinutes ?? 8),
});

export const isLinkedInFormValid = (
  state: LinkedInChannelFormState,
): boolean => {
  const dailyLimit = Number.parseInt(state.dailySendLimit, 10);
  const pollInterval = Number.parseInt(state.pollIntervalMinutes, 10);

  if (
    !Number.isInteger(dailyLimit) ||
    dailyLimit < 1 ||
    dailyLimit > 50 ||
    !Number.isInteger(pollInterval) ||
    pollInterval < 5 ||
    pollInterval > 60
  ) {
    return false;
  }

  const trimmedProxy = state.proxyUrl.trim();

  if (isNonEmptyString(trimmedProxy)) {
    try {
      const parsed = new URL(trimmedProxy);

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
};

const StyledFieldsGrid = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[3]};
  grid-template-columns: 1fr 1fr;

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
          ) : (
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
          )}
        </StyledStack>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Safety Guardrails`}
          description={t`Built-in limits protect your account by enforcing a daily outbound cap, randomized 60–180 second delays between messages, jittered polling, and an automatic pause on security checkpoints.`}
        />
        <StyledStack>
          <StyledFieldsGrid>
            <SettingsTextInput
              instanceId="linkedin-daily-send-limit"
              label={t`Daily outbound limit (1–50)`}
              type="number"
              value={value.dailySendLimit}
              onChange={(nextValue) => updateField('dailySendLimit', nextValue)}
              disabled={disabled}
              fullWidth
            />
            <SettingsTextInput
              instanceId="linkedin-poll-interval"
              label={t`Polling interval in minutes (5–60)`}
              type="number"
              value={value.pollIntervalMinutes}
              onChange={(nextValue) =>
                updateField('pollIntervalMinutes', nextValue)
              }
              disabled={disabled}
              fullWidth
            />
          </StyledFieldsGrid>

          <StyledWarningBox>
            <IconInfoCircle
              size={theme.icon.size.md}
              stroke={theme.icon.stroke.sm}
            />
            <span>
              {t`Keep daily sends conservative (15–25/day) and use a residential proxy matching your account's normal region for best account safety.`}
            </span>
          </StyledWarningBox>
        </StyledStack>
      </Section.Root>
    </StyledStack>
  );
};
