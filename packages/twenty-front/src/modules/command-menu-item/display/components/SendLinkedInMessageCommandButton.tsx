import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useContext, useEffect, useId, useState } from 'react';
import {
  ConnectedAccountProvider,
  SettingsPath,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { IconBrandLinkedin } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Dialog } from 'twenty-ui/primitives/surfaces';

import { CommandMenuContext } from '@/command-menu-item/contexts/CommandMenuContext';
import { CommandMenuButton } from '@/command-menu/components/CommandMenuButton';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { useOpenStartAppConversationInSidePanel } from '@/side-panel/hooks/useOpenStartAppConversationInSidePanel';
import { Select } from '@/ui/input/components/Select';
import { DialogInstance } from '@/ui/layout/dialog/components/DialogInstance';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const SELECT_LINKEDIN_MESSAGE_ACCOUNT_MODAL_ID =
  'select-linkedin-message-account-modal';

const StyledPreviewWrapper = styled.div`
  cursor: not-allowed;

  & * {
    pointer-events: none;
  }
`;

type SendLinkedInMessageCommandButtonProps = {
  shouldHideLabel?: boolean;
};

export const SendLinkedInMessageCommandButton = ({
  shouldHideLabel = false,
}: SendLinkedInMessageCommandButtonProps) => {
  const { t } = useLingui();
  const instanceId = useId();
  const { commandMenuContextApi, isInPreviewMode } =
    useContext(CommandMenuContext);
  const {
    channels,
    loading: channelsLoading,
    hasLoaded: channelsHasLoaded,
  } = useMyMessageChannels();
  const { openStartAppConversationInSidePanel } =
    useOpenStartAppConversationInSidePanel();
  const { openDialog, closeDialog } = useDialog();
  const { enqueueToast } = useToast();
  const navigateSettings = useNavigateSettings();
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');

  const isSinglePersonSelected =
    commandMenuContextApi.objectMetadataItem.nameSingular ===
      StandardObjectNameSingular.Person &&
    commandMenuContextApi.numberOfSelectedRecords === 1;

  const selectedRecord = commandMenuContextApi.selectedRecords[0];
  const selectedPersonId =
    isSinglePersonSelected && typeof selectedRecord?.id === 'string'
      ? selectedRecord.id
      : '';

  const recordStore = useAtomFamilyStateValue(
    recordStoreFamilyState,
    selectedPersonId,
  );

  const modalId = `${SELECT_LINKEDIN_MESSAGE_ACCOUNT_MODAL_ID}-${instanceId}-${selectedPersonId}`;

  useEffect(() => {
    return () => {
      if (isNonEmptyString(selectedPersonId)) {
        closeDialog(modalId);
      }
    };
  }, [closeDialog, modalId, selectedPersonId]);

  if (!isSinglePersonSelected || !isNonEmptyString(selectedPersonId)) {
    return null;
  }

  const activeLinkedInChannels = channels.filter(
    (channel) =>
      channel.connectedAccount?.provider ===
        ConnectedAccountProvider.LINKEDIN && channel.isSyncEnabled,
  );

  const effectiveChannelId = activeLinkedInChannels.some(
    (channel) => channel.id === selectedChannelId,
  )
    ? selectedChannelId
    : (activeLinkedInChannels[0]?.id ?? '');

  const openConversationForChannel = (channelId: string) => {
    const channel = activeLinkedInChannels.find(
      (candidate) => candidate.id === channelId,
    );

    if (!isDefined(channel)) {
      return;
    }

    openStartAppConversationInSidePanel({
      messageChannelId: channel.id,
      personId: selectedPersonId,
      channelLabel: channel.displayName ?? t`LinkedIn`,
    });
  };

  const handleClick = () => {
    if (channelsLoading && !channelsHasLoaded) {
      return;
    }

    if (activeLinkedInChannels.length === 0) {
      enqueueToast({
        status: 'info',
        children: t`Connect an active LinkedIn account in Settings to send LinkedIn messages.`,
      });
      navigateSettings(
        SettingsPath.WorkspaceCommunications,
        undefined,
        undefined,
        undefined,
        SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN,
      );

      return;
    }

    const linkedInUrl =
      recordStore?.linkedinLink?.primaryLinkUrl ??
      (typeof selectedRecord?.linkedinLink === 'object' &&
      selectedRecord.linkedinLink !== null &&
      'primaryLinkUrl' in selectedRecord.linkedinLink &&
      typeof selectedRecord.linkedinLink.primaryLinkUrl === 'string'
        ? selectedRecord.linkedinLink.primaryLinkUrl
        : '');

    if (!isNonEmptyString(linkedInUrl.trim())) {
      enqueueToast({
        status: 'info',
        children: t`This contact does not have a LinkedIn profile URL yet.`,
      });

      return;
    }

    if (activeLinkedInChannels.length > 1) {
      openDialog(modalId);

      return;
    }

    openConversationForChannel(activeLinkedInChannels[0].id);
  };

  const command = {
    key: 'send-linkedin-message',
    label: t`Send LinkedIn Message`,
    shortLabel: t`Message`,
    Icon: IconBrandLinkedin,
  };

  if (isInPreviewMode) {
    return (
      <StyledPreviewWrapper>
        <CommandMenuButton
          command={command}
          shouldHideLabel={shouldHideLabel}
        />
      </StyledPreviewWrapper>
    );
  }

  return (
    <>
      <CommandMenuButton
        command={command}
        onClick={handleClick}
        shouldHideLabel={shouldHideLabel}
      />
      <DialogInstance
        dialogId={modalId}
        renderInDocumentBody={true}
        dismissible={true}
      >
        {({ onKeyDown }) => (
          <Dialog.Popup
            onKeyDown={onKeyDown}
            data-globally-prevent-click-outside
            size="sm"
          >
            <Dialog.Header>
              <Dialog.Title>{t`Choose LinkedIn Account`}</Dialog.Title>
              <Dialog.Description>
                {t`Select which LinkedIn account to send this message from.`}
              </Dialog.Description>
            </Dialog.Header>
            <Dialog.Body>
              <Select
                dropdownId={`send-linkedin-message-account-${instanceId}-${selectedPersonId}`}
                label={t`From LinkedIn account`}
                fullWidth
                value={effectiveChannelId}
                options={activeLinkedInChannels.map((channel) => ({
                  label:
                    channel.displayName ??
                    channel.connectedAccount?.handle ??
                    t`LinkedIn`,
                  value: channel.id,
                }))}
                onChange={setSelectedChannelId}
                dropdownWidth={GenericDropdownContentWidth.ExtraLarge}
              />
            </Dialog.Body>
            <Dialog.Footer>
              <Button
                variant="outline"
                size="sm"
                onClick={() => closeDialog(modalId)}
              >
                {t`Cancel`}
              </Button>
              <Button
                variant="solid"
                color="accent"
                size="sm"
                startIcon={<IconBrandLinkedin />}
                disabled={!isNonEmptyString(effectiveChannelId)}
                onClick={() => {
                  closeDialog(modalId);
                  openConversationForChannel(effectiveChannelId);
                }}
              >
                {t`Continue`}
              </Button>
            </Dialog.Footer>
          </Dialog.Popup>
        )}
      </DialogInstance>
    </>
  );
};
