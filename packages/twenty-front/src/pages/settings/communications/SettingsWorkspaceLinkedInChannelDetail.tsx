import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { Callout, useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import {
  IconBrandLinkedin,
  IconChevronDown,
  IconChevronUp,
  IconPlug,
  IconRefresh,
  IconTrash,
} from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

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
  areLinkedInFormStatesEqual,
  createInitialLinkedInFormState,
  isLinkedInFormValid,
  isLinkedInProxyUrlValid,
  type LinkedInChannelFormState,
  SettingsWorkspaceLinkedInForm,
} from '@/settings/workspace/components/SettingsWorkspaceLinkedInForm';
import { SettingsWorkspaceLinkedInLoginModal } from '@/settings/workspace/components/SettingsWorkspaceLinkedInLoginModal';
import { SettingsWorkspaceLinkedInProxyWarningDialog } from '@/settings/workspace/components/SettingsWorkspaceLinkedInProxyWarningDialog';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { ConfirmationDialog } from '@/ui/layout/dialog/components/ConfirmationDialog';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { activeTabIdComponentState } from '@/ui/layout/tab-list/states/activeTabIdComponentState';
import { useSetAtomComponentState } from '@/ui/utilities/state/jotai/hooks/useSetAtomComponentState';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';
import { NotFound } from '~/pages/not-found/NotFound';

const DELETE_LINKEDIN_CHANNEL_MODAL_ID = 'delete-linkedin-channel-modal';
const RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID =
  'reconnect-linkedin-browser-login-modal';
const RECONNECT_LINKEDIN_PROXY_WARNING_MODAL_ID =
  'reconnect-linkedin-proxy-warning-modal';
const LINKEDIN_CHANNEL_TAB_LIST_ID = 'linkedin-channel-detail-tabs';
const LINKEDIN_DETAIL_PROXY_SECTION_ID = 'linkedin-detail-proxy-section';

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

const StyledSyncMetaLabel = styled.span`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledSyncMetaGrid = styled.div`
  display: grid;
  gap: ${themeCssVariables.spacing[2]};
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledSyncStatItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing['0.5']};
`;

const StyledSyncStatLabel = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
`;

const StyledSyncStatValue = styled.span`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledDetailsToggleRow = styled.div`
  border-top: 1px solid ${themeCssVariables.border.color.light};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
`;

const StyledSyncActionsRow = styled.div`
  align-items: center;
  border-top: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledSyncButtonGroup = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

export const SettingsWorkspaceLinkedInChannelDetail = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { messageChannelId } = useParams<{ messageChannelId: string }>();
  const { channels, loading, refetch } = useLinkedInChannels();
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
  const [loadedChannelId, setLoadedChannelId] = useState<string | null>(null);
  const [formResetVersion, setFormResetVersion] = useState(0);
  const [syncRefreshCount, setSyncRefreshCount] = useState(0);
  const [shouldFocusProxySection, setShouldFocusProxySection] = useState(false);
  const [isShowingSyncDetails, setIsShowingSyncDetails] = useState(false);

  const tabListComponentInstanceId = `${LINKEDIN_CHANNEL_TAB_LIST_ID}-${messageChannelId}`;
  const setActiveTabId = useSetAtomComponentState(
    activeTabIdComponentState,
    tabListComponentInstanceId,
  );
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
    if (isDefined(channel) && loadedChannelId !== channel.id) {
      setLoadedChannelId(channel.id);
      setDisplayNameDraft(null);
      setFormState(createInitialLinkedInFormState(channel));
      setFormResetVersion((version) => version + 1);
    }
  }, [channel, loadedChannelId]);

  useEffect(() => {
    if (syncRefreshCount === 0) {
      return;
    }

    const timer = setTimeout(() => {
      void refetch();
    }, 4_000);

    return () => {
      clearTimeout(timer);
    };
  }, [refetch, syncRefreshCount]);

  useEffect(() => {
    if (
      !shouldFocusProxySection ||
      activeTabId !== LINKEDIN_CHANNEL_TAB_IDS.CONNECTION
    ) {
      return;
    }

    setShouldFocusProxySection(false);
    const sectionElement = document.getElementById(
      LINKEDIN_DETAIL_PROXY_SECTION_ID,
    );

    sectionElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const proxyInput = document.querySelector<HTMLInputElement>(
      '[data-testid="linkedin-proxy-url-input"]',
    );

    proxyInput?.focus();
  }, [activeTabId, shouldFocusProxySection]);

  const initialFormState = useMemo(
    () => (isDefined(channel) ? createInitialLinkedInFormState(channel) : null),
    [channel],
  );

  const effectiveFormState = formState ?? initialFormState;

  const reconnectSessionOptions = useMemo(() => {
    if (!isDefined(channel) || !isDefined(effectiveFormState)) {
      return undefined;
    }

    const trimmedProxy = effectiveFormState.proxyUrl.trim();
    const proxyOptions = effectiveFormState.clearProxy
      ? { clearProxy: true }
      : isNonEmptyString(trimmedProxy) && isLinkedInProxyUrlValid(trimmedProxy)
        ? { proxyUrl: trimmedProxy }
        : {};

    if (!isLinkedInFormValid(effectiveFormState)) {
      return {
        existingChannelId: channel.id,
        ...proxyOptions,
      };
    }

    const trimmedTimezone = effectiveFormState.timezone.trim();
    const dailySendLimit = Number.parseInt(
      effectiveFormState.dailySendLimit,
      10,
    );
    const hourlySendLimit = Number.parseInt(
      effectiveFormState.hourlySendLimit,
      10,
    );
    const dailyNewConversationLimit = Number.parseInt(
      effectiveFormState.dailyNewConversationLimit,
      10,
    );
    const pollIntervalMinutes = Number.parseInt(
      effectiveFormState.pollIntervalMinutes,
      10,
    );
    const activeHoursStart = Number.parseInt(
      effectiveFormState.activeHoursStart,
      10,
    );
    const activeHoursEnd = Number.parseInt(
      effectiveFormState.activeHoursEnd,
      10,
    );

    return {
      existingChannelId: channel.id,
      ...proxyOptions,
      ...(Number.isInteger(dailySendLimit) ? { dailySendLimit } : {}),
      ...(Number.isInteger(hourlySendLimit) ? { hourlySendLimit } : {}),
      ...(Number.isInteger(dailyNewConversationLimit)
        ? { dailyNewConversationLimit }
        : {}),
      isWarmupEnabled: effectiveFormState.isWarmupEnabled,
      ...(Number.isInteger(pollIntervalMinutes) ? { pollIntervalMinutes } : {}),
      activeHoursEnabled: effectiveFormState.activeHoursEnabled,
      ...(Number.isInteger(activeHoursStart) ? { activeHoursStart } : {}),
      ...(Number.isInteger(activeHoursEnd) ? { activeHoursEnd } : {}),
      ...(isNonEmptyString(trimmedTimezone)
        ? { timezone: trimmedTimezone }
        : {}),
    };
  }, [channel, effectiveFormState]);

  if (loading) {
    return <SettingsSkeletonLoader />;
  }

  if (
    !isDefined(channel) ||
    !isDefined(effectiveFormState) ||
    !isDefined(initialFormState)
  ) {
    return <NotFound />;
  }

  const isFormDirty = !areLinkedInFormStatesEqual(
    effectiveFormState,
    initialFormState,
  );
  const canSaveConnection =
    isFormDirty && isLinkedInFormValid(effectiveFormState) && !updating;
  const canLaunchReconnect =
    !updating && isLinkedInFormValid(effectiveFormState);
  const willUseProxyOnReconnect =
    !effectiveFormState.clearProxy &&
    (isNonEmptyString(effectiveFormState.proxyUrl.trim()) || channel.hasProxy);

  const handleRequestReconnect = () => {
    if (!willUseProxyOnReconnect) {
      openDialog(RECONNECT_LINKEDIN_PROXY_WARNING_MODAL_ID);

      return;
    }

    openDialog(RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID);
  };

  const focusDetailProxySection = () => {
    if (activeTabId !== LINKEDIN_CHANNEL_TAB_IDS.CONNECTION) {
      setActiveTabId(LINKEDIN_CHANNEL_TAB_IDS.CONNECTION);
      navigateSettings(
        SettingsPath.LinkedInChannelDetail,
        { messageChannelId: channel.id },
        undefined,
        undefined,
        LINKEDIN_CHANNEL_TAB_IDS.CONNECTION,
      );
      setShouldFocusProxySection(true);

      return;
    }

    const sectionElement = document.getElementById(
      LINKEDIN_DETAIL_PROXY_SECTION_ID,
    );

    sectionElement?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const proxyInput = document.querySelector<HTMLInputElement>(
      '[data-testid="linkedin-proxy-url-input"]',
    );

    proxyInput?.focus();
  };

  const commitDisplayName = async () => {
    const trimmed = (displayNameDraft ?? channel.displayName ?? '').trim();
    const current = channel.displayName ?? '';

    setDisplayNameDraft(null);

    if (trimmed === current) {
      return;
    }

    try {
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
    } catch {
      // Error toast is already displayed by useUpdateLinkedInChannel
    }
  };

  const handleSaveConnection = async () => {
    const trimmedProxy = effectiveFormState.proxyUrl.trim();
    const trimmedTimezone = effectiveFormState.timezone.trim();

    try {
      const result = await updateLinkedInChannel({
        id: channel.id,
        ...(effectiveFormState.clearProxy
          ? { clearProxy: true }
          : isNonEmptyString(trimmedProxy)
            ? { proxyUrl: trimmedProxy }
            : {}),
        dailySendLimit: Number.parseInt(effectiveFormState.dailySendLimit, 10),
        hourlySendLimit: Number.parseInt(
          effectiveFormState.hourlySendLimit,
          10,
        ),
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
        setFormResetVersion((version) => version + 1);
        enqueueToast({
          status: 'success',
          children: t`LinkedIn connection updated`,
        });
      }
    } catch {
      // Error toast is already displayed by useUpdateLinkedInChannel
    }
  };

  const handleToggleSyncEnabled = async (nextValue: boolean) => {
    try {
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
    } catch {
      // Error toast is already displayed by useUpdateLinkedInChannel
    }
  };

  const handleSyncNow = async () => {
    try {
      const result = await triggerLinkedInChannelSync(channel.id);

      if (result.data?.triggerLinkedInChannelSync) {
        enqueueToast({
          status: 'success',
          children: t`LinkedIn sync queued`,
        });
        setSyncRefreshCount((count) => count + 1);
      }
    } catch {
      // Error toast is already displayed by useTriggerLinkedInChannelSync
    }
  };

  const handleDelete = async () => {
    try {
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
    } catch {
      // Error toast is already displayed by useDeleteLinkedInChannel
    }
  };

  const lastSyncedLabel = channel.syncedAt
    ? new Date(channel.syncedAt).toLocaleString()
    : t`Not synced yet`;
  const nextPollLabel = channel.nextPollAfter
    ? new Date(channel.nextPollAfter).toLocaleTimeString()
    : t`Scheduled`;
  const warmupLabel =
    channel.warmupStage === 'stage1'
      ? t`Stage 1 (Day ${channel.warmupDayNumber})`
      : channel.warmupStage === 'stage2'
        ? t`Stage 2 (Day ${channel.warmupDayNumber})`
        : channel.warmupStage === 'complete'
          ? t`Complete (Day ${channel.warmupDayNumber})`
          : t`Disabled`;
  const proxyHealthLabel = !channel.hasProxy
    ? t`Direct connection (no proxy)`
    : isNonEmptyString(channel.lastProxyIp)
      ? isNonEmptyString(channel.lastProxyCountry)
        ? `${channel.lastProxyCountry} (${channel.lastProxyIp})`
        : channel.lastProxyIp
      : (channel.proxyHostDisplay ?? t`Configured`);
  const sessionFingerprintLabel = channel.hasCompanionCookies
    ? t`Full browser session`
    : t`Basic (reconnect to upgrade)`;
  const hasThrottleBackoff =
    isDefined(channel.throttleRetryAfter) &&
    Date.parse(channel.throttleRetryAfter) > Date.now();
  const throttleRetryLabel = channel.throttleRetryAfter
    ? new Date(channel.throttleRetryAfter).toLocaleTimeString()
    : '';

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
          <Callout
            status="error"
            fullWidth
            title={t`LinkedIn session paused`}
            description={
              channel.authFailedReason
                ? t`${channel.authFailedReason}. Sign in again to resume.`
                : t`LinkedIn asked for a security check. Sign in again to resume.`
            }
            action={
              <Button
                startIcon={<IconBrandLinkedin />}
                variant="solid"
                color="accent"
                size="sm"
                onClick={handleRequestReconnect}
              >
                {t`Sign in again`}
              </Button>
            }
          />
        ) : isNonEmptyString(channel.proxyDriftWarning) ? (
          <Callout
            status="warning"
            fullWidth
            title={t`Proxy location changed`}
            description={channel.proxyDriftWarning}
          />
        ) : hasThrottleBackoff ? (
          <Callout
            status="warning"
            fullWidth
            title={t`Sync is retrying`}
            description={t`Attempt ${channel.throttleFailureCount}. Next try at ${throttleRetryLabel}.`}
          />
        ) : null}

        {activeTabId === LINKEDIN_CHANNEL_TAB_IDS.SYNC ? (
          <>
            <Section.Root>
              <Section.Header
                title={t`Sync status`}
                description={t`Today's sending and sync activity`}
              />
              <Card.Root>
                <StyledSyncMetaGrid>
                  <StyledSyncStatItem>
                    <StyledSyncStatLabel>{t`Sent today`}</StyledSyncStatLabel>
                    <StyledSyncStatValue>
                      {`${channel.dailySendCount} / ${channel.effectiveDailySendLimit}`}
                    </StyledSyncStatValue>
                  </StyledSyncStatItem>
                  <StyledSyncStatItem>
                    <StyledSyncStatLabel>{t`Queued`}</StyledSyncStatLabel>
                    <StyledSyncStatValue>
                      {channel.queuedSendCount > 0
                        ? t`${channel.queuedSendCount} messages`
                        : t`None`}
                    </StyledSyncStatValue>
                  </StyledSyncStatItem>
                  <StyledSyncStatItem>
                    <StyledSyncStatLabel>{t`Warm-up`}</StyledSyncStatLabel>
                    <StyledSyncStatValue>{warmupLabel}</StyledSyncStatValue>
                  </StyledSyncStatItem>
                  <StyledSyncStatItem>
                    <StyledSyncStatLabel>{t`Last synced`}</StyledSyncStatLabel>
                    <StyledSyncStatValue>{lastSyncedLabel}</StyledSyncStatValue>
                  </StyledSyncStatItem>
                </StyledSyncMetaGrid>
                {isShowingSyncDetails && (
                  <StyledSyncMetaGrid>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Sent this hour`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {`${channel.hourlySendCount} / ${channel.hourlySendLimit}`}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`New conversations today`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {`${channel.dailyNewConversationCount} / ${channel.effectiveDailyNewConversationLimit}`}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Connections today`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {`${channel.dailyConnectionCount} / ${channel.effectiveDailyConnectionLimit}`}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Connections this week`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {`${channel.weeklyConnectionCount} / ${channel.weeklyConnectionLimit}`}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Queued connections`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {channel.queuedConnectionCount > 0
                          ? t`${channel.queuedConnectionCount} queued`
                          : t`None`}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Next poll`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>{nextPollLabel}</StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Proxy`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {proxyHealthLabel}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                    <StyledSyncStatItem>
                      <StyledSyncStatLabel>{t`Session`}</StyledSyncStatLabel>
                      <StyledSyncStatValue>
                        {sessionFingerprintLabel}
                      </StyledSyncStatValue>
                    </StyledSyncStatItem>
                  </StyledSyncMetaGrid>
                )}
                <StyledDetailsToggleRow>
                  <Button
                    startIcon={
                      isShowingSyncDetails ? (
                        <IconChevronUp />
                      ) : (
                        <IconChevronDown />
                      )
                    }
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setIsShowingSyncDetails((isShowing) => !isShowing)
                    }
                  >
                    {isShowingSyncDetails ? t`Hide details` : t`Show details`}
                  </Button>
                </StyledDetailsToggleRow>
                <StyledSyncActionsRow>
                  <StyledSyncMetaLabel>
                    {t`Polling every ~${channel.pollIntervalMinutes} min`}
                  </StyledSyncMetaLabel>
                  <StyledSyncButtonGroup>
                    <Button
                      startIcon={<IconBrandLinkedin />}
                      variant="outline"
                      size="sm"
                      disabled={updating}
                      onClick={handleRequestReconnect}
                    >
                      {t`Reconnect session`}
                    </Button>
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
                  </StyledSyncButtonGroup>
                </StyledSyncActionsRow>
              </Card.Root>
            </Section.Root>

            <Section.Root>
              <Section.Header
                title={t`Sync`}
                description={t`Pause or resume message sync for this account`}
              />
              <Card.Root>
                <SettingsOptionCardContentSwitch
                  Icon={IconRefresh}
                  title={t`Enable LinkedIn sync`}
                  description={t`Import new DMs and reply from the Inbox`}
                  checked={channel.isSyncEnabled}
                  disabled={updating || isDefined(channel.authFailedAt)}
                  onChange={handleToggleSyncEnabled}
                />
              </Card.Root>
            </Section.Root>
          </>
        ) : (
          <>
            <Section.Root>
              <Section.Header
                title={t`LinkedIn profile`}
                description={t`The profile this account is signed in as`}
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
                key={`${channel.id}-${formResetVersion}`}
                value={effectiveFormState}
                onChange={setFormState}
                existing={channel}
                disabled={updating}
                proxySectionId={LINKEDIN_DETAIL_PROXY_SECTION_ID}
              />
              <StyledSaveRow>
                <Button
                  startIcon={<IconBrandLinkedin />}
                  variant="outline"
                  size="sm"
                  disabled={!canLaunchReconnect}
                  onClick={handleRequestReconnect}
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

      <SettingsWorkspaceLinkedInProxyWarningDialog
        dialogId={RECONNECT_LINKEDIN_PROXY_WARNING_MODAL_ID}
        onConfirm={() => openDialog(RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID)}
        onClose={focusDetailProxySection}
      />

      <SettingsWorkspaceLinkedInLoginModal
        dialogId={RECONNECT_LINKEDIN_BROWSER_LOGIN_MODAL_ID}
        sessionOptions={reconnectSessionOptions}
        onAuthenticated={(updatedChannel) => {
          setFormState(createInitialLinkedInFormState(updatedChannel));
          setFormResetVersion((version) => version + 1);
        }}
      />

      <ConfirmationDialog
        dialogId={DELETE_LINKEDIN_CHANNEL_MODAL_ID}
        title={t`Delete LinkedIn account`}
        subtitle={t`Disconnect ${channel.displayName || channel.handle}? Its saved session is removed and message sync stops.`}
        onConfirmClick={handleDelete}
        confirmButtonText={t`Delete`}
        confirmButtonColor="danger"
        loading={deleting}
      />
    </SettingsPageLayout>
  );
};
