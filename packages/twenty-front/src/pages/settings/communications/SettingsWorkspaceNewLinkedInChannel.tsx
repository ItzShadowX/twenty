import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useCallback, useMemo, useState } from 'react';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';
import { Section } from 'twenty-ui/components/layout';
import { IconBrandLinkedin } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import {
  createInitialLinkedInFormState,
  isLinkedInFormValid,
  SettingsWorkspaceLinkedInForm,
} from '@/settings/workspace/components/SettingsWorkspaceLinkedInForm';
import { SettingsWorkspaceLinkedInLoginModal } from '@/settings/workspace/components/SettingsWorkspaceLinkedInLoginModal';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { ConfirmationDialog } from '@/ui/layout/dialog/components/ConfirmationDialog';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID = 'new-linkedin-browser-login-modal';
const NEW_LINKEDIN_PROXY_WARNING_MODAL_ID = 'new-linkedin-proxy-warning-modal';
const LINKEDIN_PROXY_SECTION_ID = 'linkedin-new-proxy-section';

const StyledQuickConnectRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledQuickConnectCopy = styled.div`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
  line-height: 1.5;
`;

export const SettingsWorkspaceNewLinkedInChannel = () => {
  const { t } = useLingui();
  const navigate = useNavigateSettings();
  const { openDialog } = useDialog();

  const [displayName, setDisplayName] = useState('');
  const [formState, setFormState] = useState(() =>
    createInitialLinkedInFormState(),
  );

  const canSignIn = isLinkedInFormValid(formState);
  const hasConfiguredProxy = isNonEmptyString(formState.proxyUrl.trim());

  const navigateBackToLinkedInTab = useCallback(() => {
    navigate(
      SettingsPath.WorkspaceCommunications,
      undefined,
      undefined,
      undefined,
      SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN,
    );
  }, [navigate]);

  const browserLoginSessionOptions = useMemo(() => {
    const trimmedDisplayName = displayName.trim();
    const trimmedProxy = formState.proxyUrl.trim();
    const trimmedTimezone = formState.timezone.trim();
    const dailySendLimit = Number.parseInt(formState.dailySendLimit, 10);
    const hourlySendLimit = Number.parseInt(formState.hourlySendLimit, 10);
    const dailyNewConversationLimit = Number.parseInt(
      formState.dailyNewConversationLimit,
      10,
    );
    const pollIntervalMinutes = Number.parseInt(
      formState.pollIntervalMinutes,
      10,
    );
    const activeHoursStart = Number.parseInt(formState.activeHoursStart, 10);
    const activeHoursEnd = Number.parseInt(formState.activeHoursEnd, 10);

    return {
      ...(trimmedDisplayName.length > 0
        ? { displayName: trimmedDisplayName }
        : {}),
      ...(trimmedProxy.length > 0 ? { proxyUrl: trimmedProxy } : {}),
      ...(Number.isInteger(dailySendLimit) ? { dailySendLimit } : {}),
      ...(Number.isInteger(hourlySendLimit) ? { hourlySendLimit } : {}),
      ...(Number.isInteger(dailyNewConversationLimit)
        ? { dailyNewConversationLimit }
        : {}),
      isWarmupEnabled: formState.isWarmupEnabled,
      ...(Number.isInteger(pollIntervalMinutes) ? { pollIntervalMinutes } : {}),
      activeHoursEnabled: formState.activeHoursEnabled,
      ...(Number.isInteger(activeHoursStart) ? { activeHoursStart } : {}),
      ...(Number.isInteger(activeHoursEnd) ? { activeHoursEnd } : {}),
      ...(trimmedTimezone.length > 0 ? { timezone: trimmedTimezone } : {}),
    };
  }, [displayName, formState]);

  const handleBrowserAuthenticated = useCallback(
    (channel: LinkedInChannel) => {
      navigate(SettingsPath.LinkedInChannelDetail, {
        messageChannelId: channel.id,
      });
    },
    [navigate],
  );

  const focusProxyInput = () => {
    const sectionElement = document.getElementById(LINKEDIN_PROXY_SECTION_ID);

    sectionElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const proxyInput = document.querySelector<HTMLInputElement>(
      '[data-testid="linkedin-proxy-url-input"]',
    );

    proxyInput?.focus();
  };

  const handleSignInClick = () => {
    if (!hasConfiguredProxy) {
      openDialog(NEW_LINKEDIN_PROXY_WARNING_MODAL_ID);

      return;
    }

    openDialog(NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID);
  };

  return (
    <SettingsPageLayout
      title={t`New LinkedIn Account`}
      links={[
        {
          children: t`Workspace`,
          href: getSettingsPath(SettingsPath.General),
        },
        {
          children: t(SETTINGS_COMMUNICATION_PAGE.label),
          href: `${getSettingsPath(SettingsPath.WorkspaceCommunications)}#${SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN}`,
        },
        { children: t`New LinkedIn Account` },
      ]}
      actionButton={
        <Button variant="outline" size="sm" onClick={navigateBackToLinkedInTab}>
          {t`Cancel`}
        </Button>
      }
    >
      <SettingsPageContainer>
        <SettingsWorkspaceLinkedInForm
          value={formState}
          onChange={setFormState}
          sections="proxy"
          proxySectionId={LINKEDIN_PROXY_SECTION_ID}
        />

        <Section.Root>
          <Section.Header
            title={t`Sign in with LinkedIn`}
            description={t`Sign in inside an isolated browser window—including 2FA and verification. Configure and test your Network Proxy above before signing in to avoid logging in from your server's IP.`}
          />
          <Card.Root>
            <StyledQuickConnectRow>
              <StyledQuickConnectCopy>
                {hasConfiguredProxy
                  ? t`Opens a temporary LinkedIn login browser routed through your configured proxy. Once your feed loads, your encrypted session is saved automatically.`
                  : t`No Network Proxy configured yet. Add a residential proxy above first, or click Sign in with LinkedIn to review the server IP warning.`}
              </StyledQuickConnectCopy>
              <Button
                startIcon={<IconBrandLinkedin />}
                variant="solid"
                color="accent"
                size="sm"
                disabled={!canSignIn}
                onClick={handleSignInClick}
              >
                {t`Sign in with LinkedIn`}
              </Button>
            </StyledQuickConnectRow>
          </Card.Root>
        </Section.Root>

        <Section.Root>
          <Section.Header
            title={t`Display Name (optional)`}
            description={t`Defaults to your LinkedIn profile name automatically after signing in.`}
          />
          <SettingsTextInput
            instanceId="linkedin-channel-display-name"
            label={t`Display Name`}
            placeholder={t`Sales Founder Account`}
            value={displayName}
            maxLength={255}
            onChange={setDisplayName}
            fullWidth
          />
        </Section.Root>

        <SettingsWorkspaceLinkedInForm
          value={formState}
          onChange={setFormState}
          sections="guardrails"
        />
      </SettingsPageContainer>

      <ConfirmationDialog
        dialogId={NEW_LINKEDIN_PROXY_WARNING_MODAL_ID}
        title={t`Set up a Network Proxy first?`}
        subtitle={t`No residential proxy is configured. Signing in without a proxy will connect directly from your server's datacenter IP, which often triggers LinkedIn security checkpoints or account restrictions.`}
        onConfirmClick={() => openDialog(NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID)}
        onClose={focusProxyInput}
        confirmButtonText={t`Sign in on server IP anyway`}
        confirmButtonColor="danger"
      />

      <SettingsWorkspaceLinkedInLoginModal
        dialogId={NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID}
        sessionOptions={browserLoginSessionOptions}
        onAuthenticated={handleBrowserAuthenticated}
      />
    </SettingsPageLayout>
  );
};
