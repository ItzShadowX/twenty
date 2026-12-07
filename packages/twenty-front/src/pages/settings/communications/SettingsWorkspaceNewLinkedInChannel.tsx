import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useCallback, useMemo, useState } from 'react';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import { IconBrandLinkedin } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { useCreateLinkedInChannel } from '@/settings/accounts/hooks/useCreateLinkedInChannel';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { SaveAndCancelButtons } from '@/settings/components/SaveAndCancelButtons/SaveAndCancelButtons';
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
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID =
  'new-linkedin-browser-login-modal';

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
  const { enqueueToast } = useToast();
  const { openDialog } = useDialog();
  const { createLinkedInChannel, loading } = useCreateLinkedInChannel();

  const [displayName, setDisplayName] = useState('');
  const [formState, setFormState] = useState(() =>
    createInitialLinkedInFormState(),
  );

  const canSave = isLinkedInFormValid(formState) && !loading;

  const browserLoginSessionOptions = useMemo(() => {
    const trimmedDisplayName = displayName.trim();
    const trimmedProxy = formState.proxyUrl.trim();
    const trimmedUserAgent = formState.userAgent.trim();
    const dailySendLimit = Number.parseInt(formState.dailySendLimit, 10);
    const pollIntervalMinutes = Number.parseInt(
      formState.pollIntervalMinutes,
      10,
    );

    return {
      ...(trimmedDisplayName.length > 0
        ? { displayName: trimmedDisplayName }
        : {}),
      ...(trimmedProxy.length > 0 ? { proxyUrl: trimmedProxy } : {}),
      ...(trimmedUserAgent.length > 0 ? { userAgent: trimmedUserAgent } : {}),
      ...(Number.isInteger(dailySendLimit) ? { dailySendLimit } : {}),
      ...(Number.isInteger(pollIntervalMinutes) ? { pollIntervalMinutes } : {}),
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

  const navigateBackToLinkedInTab = useCallback(() => {
    navigate(
      SettingsPath.WorkspaceCommunications,
      undefined,
      undefined,
      undefined,
      SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN,
    );
  }, [navigate]);

  const handleSave = useCallback(async () => {
    const trimmedDisplayName = displayName.trim();
    const trimmedProxy = formState.proxyUrl.trim();
    const trimmedUserAgent = formState.userAgent.trim();

    const result = await createLinkedInChannel({
      liAt: formState.liAt.trim(),
      jsessionId: formState.jsessionId.trim(),
      displayName:
        trimmedDisplayName.length > 0 ? trimmedDisplayName : undefined,
      proxyUrl: trimmedProxy.length > 0 ? trimmedProxy : undefined,
      userAgent: trimmedUserAgent.length > 0 ? trimmedUserAgent : undefined,
      dailySendLimit: Number.parseInt(formState.dailySendLimit, 10),
      pollIntervalMinutes: Number.parseInt(formState.pollIntervalMinutes, 10),
    });

    const createdChannel = result.data?.createLinkedInChannel;

    if (isDefined(createdChannel)) {
      enqueueToast({
        status: 'success',
        children: t`LinkedIn account connected`,
      });
      navigate(SettingsPath.LinkedInChannelDetail, {
        messageChannelId: createdChannel.id,
      });
    }
  }, [
    createLinkedInChannel,
    displayName,
    enqueueToast,
    formState,
    navigate,
    t,
  ]);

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
        <SaveAndCancelButtons
          isSaveDisabled={!canSave}
          isCancelDisabled={loading}
          isLoading={loading}
          onCancel={navigateBackToLinkedInTab}
          onSave={handleSave}
        />
      }
    >
      <SettingsPageContainer>
        <Section.Root>
          <Section.Header
            title={t`Sign in with LinkedIn`}
            description={t`Sign in directly inside an isolated browser window—including 2FA and verification—without copying cookies manually. Configure an optional proxy below first if you want the login routed through your proxy.`}
          />
          <Card.Root>
            <StyledQuickConnectRow>
              <StyledQuickConnectCopy>
                {t`Opens a secure, temporary LinkedIn login browser. Once your feed loads, session cookies are encrypted and saved automatically.`}
              </StyledQuickConnectCopy>
              <Button
                startIcon={<IconBrandLinkedin />}
                variant="solid"
                color="accent"
                size="sm"
                disabled={loading}
                onClick={() => openDialog(NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID)}
              >
                {t`Sign in with LinkedIn`}
              </Button>
            </StyledQuickConnectRow>
          </Card.Root>
        </Section.Root>

        <Section.Root>
          <Section.Header
            title={t`Display Name (optional)`}
            description={t`Defaults to your LinkedIn profile name automatically after verifying your session.`}
          />
          <SettingsTextInput
            instanceId="linkedin-channel-display-name"
            label={t`Display Name`}
            placeholder={t`Sales Founder Account`}
            value={displayName}
            maxLength={255}
            onChange={setDisplayName}
            disabled={loading}
            fullWidth
          />
        </Section.Root>

        <SettingsWorkspaceLinkedInForm
          value={formState}
          onChange={setFormState}
          disabled={loading}
        />
      </SettingsPageContainer>
      <SettingsWorkspaceLinkedInLoginModal
        dialogId={NEW_LINKEDIN_BROWSER_LOGIN_MODAL_ID}
        sessionOptions={browserLoginSessionOptions}
        onAuthenticated={handleBrowserAuthenticated}
      />
    </SettingsPageLayout>
  );
};
