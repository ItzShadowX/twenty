import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { Section } from 'twenty-ui/components/layout';
import { IconChevronDown, IconChevronRight, IconInfoCircle } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { MOBILE_VIEWPORT, themeCssVariables, useTheme } from 'twenty-ui/theme';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';

export type LinkedInChannelFormState = {
  liAt: string;
  jsessionId: string;
  proxyUrl: string;
  clearProxy: boolean;
  userAgent: string;
  dailySendLimit: string;
  pollIntervalMinutes: string;
};

export const createInitialLinkedInFormState = (
  existing?: LinkedInChannel | null,
): LinkedInChannelFormState => ({
  liAt: '',
  jsessionId: '',
  proxyUrl: '',
  clearProxy: false,
  userAgent: existing?.userAgent ?? '',
  dailySendLimit: String(existing?.dailySendLimit ?? 25),
  pollIntervalMinutes: String(existing?.pollIntervalMinutes ?? 8),
});

export const isLinkedInFormValid = (
  state: LinkedInChannelFormState,
  existing?: LinkedInChannel | null,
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

  if (isDefined(existing)) {
    const hasLiAt = isNonEmptyString(state.liAt.trim());
    const hasJsession = isNonEmptyString(state.jsessionId.trim());

    // When rotating cookies on an existing channel, require both cookies together
    if (hasLiAt !== hasJsession) {
      return false;
    }

    return true;
  }

  return (
    isNonEmptyString(state.liAt.trim()) &&
    isNonEmptyString(state.jsessionId.trim())
  );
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

const StyledGuideToggle = styled.button`
  align-items: center;
  background: transparent;
  border: none;
  color: ${themeCssVariables.font.color.secondary};
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
  gap: ${themeCssVariables.spacing[1]};
  padding: ${themeCssVariables.spacing[3]};
  text-align: left;
  width: 100%;

  &:hover {
    color: ${themeCssVariables.font.color.primary};
  }
`;

const StyledGuideBody = styled.div`
  border-top: 1px solid ${themeCssVariables.border.color.light};
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  flex-direction: column;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[2]};
  line-height: 1.5;
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledGuideList = styled.ol`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  margin: 0;
  padding-left: ${themeCssVariables.spacing[5]};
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
  const [showGuide, setShowGuide] = useState(!isEditing);
  const [editingCookies, setEditingCookies] = useState(
    !isEditing || isDefined(existing?.authFailedAt),
  );
  const [editingProxy, setEditingProxy] = useState(!isEditing || !existing?.hasProxy);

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
          title={t`Session Cookies`}
          description={t`Cookies are encrypted at rest with workspace AES-GCM encryption and verified against LinkedIn before saving.`}
        />
        <StyledStack>
          <Card.Root>
            <StyledGuideToggle
              type="button"
              onClick={() => setShowGuide((prev) => !prev)}
            >
              {showGuide ? (
                <IconChevronDown size={theme.icon.size.sm} />
              ) : (
                <IconChevronRight size={theme.icon.size.sm} />
              )}
              <span>{t`How to copy li_at and JSESSIONID from your browser`}</span>
            </StyledGuideToggle>
            {showGuide ? (
              <StyledGuideBody>
                <StyledGuideList>
                  <li>
                    {t`Open linkedin.com in Chrome or Edge while signed in to the account you want to connect.`}
                  </li>
                  <li>
                    {t`Press F12 → open the Application tab → expand Cookies → click https://www.linkedin.com.`}
                  </li>
                  <li>
                    {t`Copy the Value of li_at and the Value of JSESSIONID (for example, ajax:1234567890) and paste both below.`}
                  </li>
                </StyledGuideList>
              </StyledGuideBody>
            ) : null}
          </Card.Root>

          {isEditing && !editingCookies ? (
            <StyledInlineRow>
              <StyledHintText>
                {t`Session cookies are stored and encrypted. Replace both cookies whenever LinkedIn asks you to re-authenticate.`}
              </StyledHintText>
              <Button
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => setEditingCookies(true)}
              >
                {t`Replace cookies`}
              </Button>
            </StyledInlineRow>
          ) : (
            <StyledStack>
              <SettingsTextInput
                instanceId="linkedin-li-at-cookie"
                label={t`li_at Cookie`}
                type="password"
                placeholder="AQEDAR..."
                value={value.liAt}
                onChange={(nextValue) => updateField('liAt', nextValue)}
                disabled={disabled}
                fullWidth
              />
              <SettingsTextInput
                instanceId="linkedin-jsessionid-cookie"
                label={t`JSESSIONID Cookie`}
                type="password"
                placeholder="ajax:1234567890123456789"
                value={value.jsessionId}
                onChange={(nextValue) => updateField('jsessionId', nextValue)}
                disabled={disabled}
                fullWidth
              />
            </StyledStack>
          )}
        </StyledStack>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Network & Proxy (Recommended)`}
          description={t`Route requests through a dedicated residential HTTP/HTTPS proxy matching your usual login country to reduce checkpoint triggers.`}
        />
        <StyledStack>
          {isEditing && existing?.hasProxy && !editingProxy && !value.clearProxy ? (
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

          <SettingsTextInput
            instanceId="linkedin-user-agent"
            label={t`Browser User-Agent (optional)`}
            placeholder="Mozilla/5.0 (Windows NT 10.0; Win64; x64) ..."
            value={value.userAgent}
            onChange={(nextValue) => updateField('userAgent', nextValue)}
            disabled={disabled}
            fullWidth
          />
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
              {t`Self-hosted LinkedIn session syncing uses LinkedIn's private web messaging endpoints. Keep daily sends conservative (15–25/day) and use a residential proxy matching your account's normal region.`}
            </span>
          </StyledWarningBox>
        </StyledStack>
      </Section.Root>
    </StyledStack>
  );
};
