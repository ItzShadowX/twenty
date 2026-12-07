import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import {
  IconAlertTriangle,
  IconBrandLinkedin,
  IconPlug,
  IconRefresh,
  IconTrash,
  IconUserPlus,
} from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import { useDeleteLinkedInChannel } from '@/settings/accounts/hooks/useDeleteLinkedInChannel';
import { useLinkedInChannels } from '@/settings/accounts/hooks/useLinkedInChannels';
import { useTriggerLinkedInChannelSync } from '@/settings/accounts/hooks/useTriggerLinkedInChannelSync';
import { useUpdateLinkedInChannel } from '@/settings/accounts/hooks/useUpdateLinkedInChannel';
import { SettingsEditableTitle } from '@/settings/components/SettingsEditableTitle';
import { SettingsOptionCardContentSwitch } from '@/settings/components/SettingsOptions/SettingsOptionCardContentSwitch';
import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsSkeletonLoader } from '@/settings/components/SettingsSkeletonLoader';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { SettingsTabBar } from '@/settings/components/layout/SettingsTabBar';
import { useSettingsActiveTabId } from '@/settings/components/layout/useSettingsActiveTabId';
import {
  createInitialLinkedInFormState,
  isLinkedInFormValid,
  type LinkedInChannelFormState,
  SettingsWorkspaceLinkedInForm,
} from '@/settings/workspace/components/SettingsWorkspaceLinkedInForm';
import { SettingsWorkspaceLinkedInLoginModal } from '@/settings/workspace/components/SettingsWorkspaceLinkedInLoginModal';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { ConfirmationDialog } from '@/ui/layout/dialog/components/ConfirmationDialog';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';
import { NotFound } from '~/pages/not-found/NotFound';

const DELETE_LINKEDIN_CHANNEL_MODAL_ID = 'delete-linkedin-channel-modal';
const RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID =
  'reconnect-linkedin-browser-login-modal';
const LINKEDIN_CHANNEL_TAB_LIST_ID = 'linkedin-channel-detail-tabs';

const LINKEDIN_CHANNEL_TAB_IDS = {
  CONNECTION: 'connection',
  SYNC: 'sync',
} as const;

const StyledSaveRow = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
  margin-top: ${themeCssVariables.spacing[2]};
`;

const StyledAlertBanner = styled.div`
  align-items: center;
  background: ${themeCssVariables.background.danger};
  border: 1px solid ${themeCssVariables.border.color.danger};
  border-radius: ${themeCssVariables.border.radius.md};
  color: ${themeCssVariables.font.color.danger};
  display: flex;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  line-height: 1.5;
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledAlertContent = styled.div`
  align-items: flex-start;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledSyncMetaRow = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]};
`;

export const SettingsWorkspaceLinkedInChannelDetail = () => {
  const { t } = useLingui();
  const theme = useTheme();
  const navigateSettings = useNavigateSettings();
  const { messageChannelId } = useParams<{ messageChannelId: string }>();
  const { channels, loading } = useLinkedInChannels();
  const { openDialog } = useDialog();
  const { enqueueToast } = useToast();
  const { updateLinkedInChannel, loading: updating } =
    useUpdateLinkedInChannel();
  const { deleteLinkedInChannel, loading: deleting } =
    useDeleteLinkedInChannel();
  const { triggerLinkedInChannelSync, loading: triggeringSync } =
    useTriggerLinkedInChannelSync();

  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const [formState, setFormState] = useState<LinkedInChannelFormState | null>(
    null,
  );

  const tabListComponentInstanceId = `${LINKEDIN_CHANNEL_TAB_LIST_ID}-${messageChannelId}`;
  const tabs = [
    {
      id: LINKEDIN_CHANNEL_TAB_IDS.CONNECTION,
      title: t`Connection`,
      Icon: IconPlug,
    },
    {
      id: LINKEDIN_CHANNEL_TAB_IDS.SYNC,
      title: t`Sync`,
      Icon: IconRefresh,
    },
  ];
  const activeTabId = useSettingsActiveTabId(
    tabListComponentInstanceId,
    tabs.map((tab) => tab.id),
  );

  const channel = channels.find((item) => item.id === messageChannelId);

  useEffect(() => {
    if (isDefined(channel) && !isDefined(formState)) {
      setFormState(createInitialLinkedInFormState(channel));
    }
  }, [channel, formState]);

  if (loading) {
    return <SettingsSkeletonLoader />;
  }

  if (!isDefined(channel)) {
    return <NotFound />;
  }

  const effectiveFormState =
    formState ?? createInitialLinkedInFormState(channel);
  const canSaveConnection = isLinkedInFormValid(effectiveFormState) && !updating;

  const commitDisplayName = async () => {
    const trimmed = (displayNameDraft ?? channel.displayName ?? '').trim();
    const current = channel.displayName ?? '';

    setDisplayNameDraft(null);

    if (trimmed === current) {
      return;
    }

    const result = await updateLinkedInChannel({
      id: channel.id,
      displayName: trimmed.length > 0 ? trimmed : null,
    });

    if (isDefined(result.data)) {
      enqueueToast({
        status: 'success',
        children: t`Display name updated`,
      });
    }
  };

  const handleSaveConnection = async () => {
    const trimmedProxy = effectiveFormState.proxyUrl.trim();
    const trimmedTimezone = effectiveFormState.timezone.trim();

    const result = await updateLinkedInChannel({
      id: channel.id,
      ...(effectiveFormState.clearProxy
        ? { clearProxy: true }
        : isNonEmptyString(trimmedProxy)
          ? { proxyUrl: trimmedProxy }
          : {}),
      dailySendLimit: Number.parseInt(effectiveFormState.dailySendLimit, 10),
      hourlySendLimit: Number.parseInt(effectiveFormState.hourlySendLimit, 10),
      dailyNewConversationLimit: Number.parseInt(
        effectiveFormState.dailyNewConversationLimit,
        10,
      ),
      isWarmupEnabled: effectiveFormState.isWarmupEnabled,
      pollIntervalMinutes: Number.parseInt(
        effectiveFormState.pollIntervalMinutes,
        10,
      ),
      activeHoursEnabled: effectiveFormState.activeHoursEnabled,
      activeHoursStart: Number.parseInt(
        effectiveFormState.activeHoursStart,
        10,
      ),
      activeHoursEnd: Number.parseInt(effectiveFormState.activeHoursEnd, 10),
      ...(isNonEmptyString(trimmedTimezone)
        ? { timezone: trimmedTimezone }
        : {}),
    });

    if (isDefined(result.data)) {
      setFormState(
        createInitialLinkedInFormState(result.data.updateLinkedInChannel),
      );
      enqueueToast({
        status: 'success',
        children: t`LinkedIn connection updated`,
      });
    }
  };

  const handleToggleSyncEnabled = async (nextValue: boolean) => {
    const result = await updateLinkedInChannel({
      id: channel.id,
      isSyncEnabled: nextValue,
    });

    if (isDefined(result.data)) {
      enqueueToast({
        status: 'success',
        children: nextValue
          ? t`LinkedIn sync enabled`
          : t`LinkedIn sync paused`,
      });
    }
  };

  const handleToggleAutoCreation = async (nextValue: boolean) => {
    const result = await updateLinkedInChannel({
      id: channel.id,
      isContactAutoCreationEnabled: nextValue,
    });

    if (isDefined(result.data)) {
      enqueueToast({
        status: 'success',
        children: t`Contact auto-creation setting updated`,
      });
    }
  };

  const handleSyncNow = async () => {
    const result = await triggerLinkedInChannelSync(channel.id);

    if (result.data?.triggerLinkedInChannelSync) {
      enqueueToast({
        status: 'success',
        children: t`LinkedIn sync queued`,
      });
    }
  };

  const handleDelete = async () => {
    await deleteLinkedInChannel(channel.id);
    enqueueToast({
      status: 'success',
      children: t`LinkedIn account deleted`,
    });
    navigateSettings(
      SettingsPath.WorkspaceCommunications,
      undefined,
      undefined,
      undefined,
      SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN,
    );
  };

  const lastSyncedLabel = channel.syncedAt
    ? new Date(channel.syncedAt).toLocaleString()
    : t`Not synced yet`;

  return (
    <SettingsPageLayout
      title={
        <SettingsEditableTitle
          instanceId="linkedin-channel-title"
          value={displayNameDraft ?? channel.displayName ?? ''}
          placeholder={channel.handle}
          disabled={updating}
          onChange={setDisplayNameDraft}
          onEnter={commitDisplayName}
          onClickOutside={commitDisplayName}
          onEscape={() => setDisplayNameDraft(null)}
        />
      }
      links={[
        {
          children: t`Workspace`,
          href: getSettingsPath(SettingsPath.General),
        },
        {
          children: t(SETTINGS_COMMUNICATION_PAGE.label),
          href: `${getSettingsPath(SettingsPath.WorkspaceCommunications)}#${SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN}`,
        },
        { children: channel.displayName || channel.handle },
      ]}
      actionButton={
        <Button
          startIcon={<IconTrash />}
          size="sm"
          disabled={deleting}
          onClick={() => openDialog(DELETE_LINKEDIN_CHANNEL_MODAL_ID)}
          variant="outline"
          color="danger"
        >{t`Delete`}</Button>
      }
      secondaryBar={
        <SettingsTabBar
          aria-label={t`LinkedIn account settings`}
          tabs={tabs}
          componentInstanceId={tabListComponentInstanceId}
        />
      }
    >
      <SettingsPageContainer>
        {isDefined(channel.authFailedAt) ? (
          <StyledAlertBanner>
            <StyledAlertContent>
              <IconAlertTriangle size={theme.icon.size.md} />
              <div>
                {channel.authFailedReason
                  ? t`Sync paused automatically: ${channel.authFailedReason}. Sign in again to resume.`
                  : t`Sync paused automatically due to a LinkedIn session error or security checkpoint. Sign in again to resume.`}
              </div>
            </StyledAlertContent>
            <Button
              startIcon={<IconBrandLinkedin />}
              variant="solid"
              color="accent"
              size="sm"
              onClick={() =>
                openDialog(RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID)
              }
            >
              {t`Sign in again`}
            </Button>
          </StyledAlertBanner>
        ) : null}

        {activeTabId === LINKEDIN_CHANNEL_TAB_IDS.SYNC ? (
          <>
            <Section.Root>
              <Section.Header
                title={t`Sync Status`}
                description={t`LinkedIn DMs are polled on a randomized schedule and synced into matching Person timelines and Inbox threads.`}
              />
              <Card.Root>
                <StyledSyncMetaRow>
                  <div>
                    {t`Last synced: ${lastSyncedLabel}`} ·{' '}
                    {t`Today: ${channel.dailySendCount}/${channel.effectiveDailySendLimit}`} ·{' '}
                    {t`This hour: ${channel.hourlySendCount}/${channel.hourlySendLimit}`} ·{' '}
                    {t`New threads today: ${channel.dailyNewConversationCount}/${channel.effectiveDailyNewConversationLimit}`}
                  </div>
                  <Button
                    startIcon={<IconRefresh />}
                    variant="outline"
                    size="sm"
                    loading={triggeringSync}
                    disabled={
                      triggeringSync ||
                      !channel.isSyncEnabled ||
                      isDefined(channel.authFailedAt)
                    }
                    onClick={handleSyncNow}
                  >
                    {t`Sync now`}
                  </Button>
                </StyledSyncMetaRow>
              </Card.Root>
            </Section.Root>

            <Section.Root>
              <Section.Header
                title={t`Sync Controls`}
                description={t`Pause background polling or control whether new LinkedIn contacts create Person records automatically.`}
              />
              <Card.Root>
                <SettingsOptionCardContentSwitch
                  Icon={IconRefresh}
                  title={t`Enable LinkedIn sync`}
                  description={t`Poll new LinkedIn DMs automatically and allow replies from Twenty's Inbox.`}
                  checked={channel.isSyncEnabled}
                  disabled={updating || isDefined(channel.authFailedAt)}
                  onChange={handleToggleSyncEnabled}
                  divider
                />
                <SettingsOptionCardContentSwitch
                  Icon={IconUserPlus}
                  title={t`Auto-create contacts`}
                  description={t`Automatically create Person records with their LinkedIn URL for people you message on LinkedIn.`}
                  checked={channel.isContactAutoCreationEnabled}
                  disabled={updating}
                  onChange={handleToggleAutoCreation}
                />
              </Card.Root>
            </Section.Root>
          </>
        ) : (
          <>
            <Section.Root>
              <Section.Header
                title={t`LinkedIn Profile`}
                description={t`The verified LinkedIn profile URL linked to this workspace channel.`}
              />
              <SettingsTextInput
                instanceId="linkedin-channel-handle"
                value={channel.handle}
                disabled
                fullWidth
              />
            </Section.Root>

            <Section.Root>
              <SettingsWorkspaceLinkedInForm
                value={effectiveFormState}
                onChange={setFormState}
                existing={channel}
                disabled={updating}
              />
              <StyledSaveRow>
                <Button
                  startIcon={<IconBrandLinkedin />}
                  variant="outline"
                  size="sm"
                  disabled={updating}
                  onClick={() =>
                    openDialog(RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID)
                  }
                >
                  {t`Sign in with LinkedIn`}
                </Button>
                <Button
                  variant="solid"
                  color="accent"
                  size="sm"
                  loading={updating}
                  disabled={!canSaveConnection}
                  onClick={handleSaveConnection}
                >
                  {t`Save connection settings`}
                </Button>
              </StyledSaveRow>
            </Section.Root>
          </>
        )}
      </SettingsPageContainer>

      <SettingsWorkspaceLinkedInLoginModal
        dialogId={RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID}
        sessionOptions={{
          existingChannelId: channel.id,
          ...(isNonEmptyString(effectiveFormState.proxyUrl.trim())
            ? { proxyUrl: effectiveFormState.proxyUrl.trim() }
            : {}),
        }}
        onAuthenticated={(updatedChannel) => {
          setFormState(createInitialLinkedInFormState(updatedChannel));
        }}
      />

      <ConfirmationDialog
        dialogId={DELETE_LINKEDIN_CHANNEL_MODAL_ID}
        title={t`Delete LinkedIn account`}
        subtitle={t`Are you sure you want to disconnect ${channel.displayName || channel.handle}? Encrypted session cookies will be removed and DM syncing will stop.`}
        onConfirmClick={handleDelete}
        confirmButtonText={t`Delete`}
        confirmButtonColor="danger"
        loading={deleting}
      />
    </SettingsPageLayout>
  );
};
