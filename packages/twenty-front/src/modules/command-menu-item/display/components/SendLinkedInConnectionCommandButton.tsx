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
import { IconBrandLinkedin, IconUserPlus } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Dialog } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { CommandMenuContext } from '@/command-menu-item/contexts/CommandMenuContext';
import { CommandMenuButton } from '@/command-menu/components/CommandMenuButton';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { useSendLinkedInConnectionRequest } from '@/settings/accounts/hooks/useSendLinkedInConnectionRequest';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { Select } from '@/ui/input/components/Select';
import { DialogInstance } from '@/ui/layout/dialog/components/DialogInstance';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const LINKEDIN_CONNECTION_NOTE_MAX_LENGTH = 300;
const LINKEDIN_CONNECTION_MODAL_ID = 'send-linkedin-connection-modal';

const StyledPreviewWrapper = styled.div`
  cursor: not-allowed;

  & * {
    pointer-events: none;
  }
`;

const StyledModalBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
  padding: ${themeCssVariables.spacing[4]};
`;

const StyledHeader = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledTitle = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.lg};
  font-weight: ${themeCssVariables.font.weight.semiBold};
`;

const StyledSubtitle = styled.div`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledNoteLabelRow = styled.div`
  align-items: center;
  display: flex;
  justify-content: space-between;
`;

const StyledLabel = styled.label`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledCharCount = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
`;

const StyledTextarea = styled.textarea`
  background: ${themeCssVariables.background.transparent.lighter};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  box-sizing: border-box;
  color: ${themeCssVariables.font.color.primary};
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  min-height: 96px;
  outline: none;
  padding: ${themeCssVariables.spacing[2]};
  resize: vertical;
  width: 100%;

  &:focus {
    border-color: ${themeCssVariables.color.blue};
  }
`;

const StyledFooter = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
  padding-top: ${themeCssVariables.spacing[1]};
`;

type SendLinkedInConnectionCommandButtonProps = {
  shouldHideLabel?: boolean;
};

export const SendLinkedInConnectionCommandButton = ({
  shouldHideLabel = false,
}: SendLinkedInConnectionCommandButtonProps) => {
  const { t } = useLingui();
  const instanceId = useId();
  const { commandMenuContextApi, isInPreviewMode } =
    useContext(CommandMenuContext);
  const {
    channels,
    loading: channelsLoading,
    hasLoaded: channelsHasLoaded,
  } = useMyMessageChannels();
  const { sendLinkedInConnectionRequest, loading } =
    useSendLinkedInConnectionRequest();
  const { openDialog, closeDialog } = useDialog();
  const { enqueueToast } = useToast();
  const navigateSettings = useNavigateSettings();

  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [note, setNote] = useState('');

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

  const modalId = `${LINKEDIN_CONNECTION_MODAL_ID}-${instanceId}-${selectedPersonId}`;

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
    (ch) => ch.id === selectedChannelId,
  )
    ? selectedChannelId
    : (activeLinkedInChannels[0]?.id ?? '');

  const linkedInUrl =
    recordStore?.linkedinLink?.primaryLinkUrl ??
    (typeof selectedRecord?.linkedinLink === 'object' &&
    selectedRecord.linkedinLink !== null &&
    'primaryLinkUrl' in selectedRecord.linkedinLink &&
    typeof selectedRecord.linkedinLink.primaryLinkUrl === 'string'
      ? selectedRecord.linkedinLink.primaryLinkUrl
      : '');

  const fallbackRecordName =
    typeof selectedRecord?.name === 'object' && selectedRecord.name !== null
      ? `${'firstName' in selectedRecord.name && typeof selectedRecord.name.firstName === 'string' ? selectedRecord.name.firstName : ''} ${'lastName' in selectedRecord.name && typeof selectedRecord.name.lastName === 'string' ? selectedRecord.name.lastName : ''}`.trim()
      : '';

  const recipientFullName =
    `${recordStore?.name?.firstName ?? ''} ${recordStore?.name?.lastName ?? ''}`.trim() ||
    fallbackRecordName ||
    linkedInUrl;

  const handleOpenModal = () => {
    if (channelsLoading && !channelsHasLoaded) {
      return;
    }

    if (activeLinkedInChannels.length === 0) {
      navigateSettings(
        SettingsPath.WorkspaceCommunications,
        undefined,
        undefined,
        undefined,
        SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN,
      );

      return;
    }

    if (!isNonEmptyString(linkedInUrl.trim())) {
      enqueueToast({
        status: 'info',
        children: t`This contact does not have a LinkedIn profile URL yet.`,
      });

      return;
    }

    setNote('');
    openDialog(modalId);
  };

  const handleSubmit = async () => {
    if (!isNonEmptyString(effectiveChannelId)) {
      return;
    }

    const trimmedNote = note.trim();

    try {
      const result = await sendLinkedInConnectionRequest({
        messageChannelId: effectiveChannelId,
        personId: selectedPersonId,
        ...(isNonEmptyString(trimmedNote) ? { note: trimmedNote } : {}),
      });

      const output = result.data?.sendLinkedInConnectionRequest;

      if (isDefined(output)) {
        closeDialog(modalId);
        setNote('');

        if (output.status === 'QUEUED') {
          enqueueToast({
            status: 'success',
            children: t`LinkedIn connection request to ${output.recipientName} queued (~${output.scheduledDelaySeconds}s safety cooldown)`,
          });
        } else {
          enqueueToast({
            status: 'success',
            children: t`LinkedIn connection request sent to ${output.recipientName}`,
          });
        }
      }
    } catch {
      // Error toast is already displayed by useSendLinkedInConnectionRequest
    }
  };

  const command = {
    key: 'send-linkedin-connection',
    label: t`Send LinkedIn Connection`,
    shortLabel: t`Connect`,
    Icon: IconUserPlus,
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
        onClick={handleOpenModal}
        shouldHideLabel={shouldHideLabel}
      />
      <DialogInstance
        dialogId={modalId}
        renderInDocumentBody={true}
        dismissible={!loading}
      >
        {(popupProps) => (
          <Dialog.Popup onKeyDown={popupProps.onKeyDown} size="md">
            <StyledModalBody>
              <StyledHeader>
                <IconBrandLinkedin />
                <StyledTitle>{t`Send LinkedIn Connection`}</StyledTitle>
              </StyledHeader>
              <StyledSubtitle>
                {t`Invite ${recipientFullName} to connect on LinkedIn.`}
              </StyledSubtitle>
              {activeLinkedInChannels.length > 1 ? (
                <Select
                  dropdownId={`send-linkedin-connection-account-${instanceId}-${selectedPersonId}`}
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
              ) : null}
              <div>
                <StyledNoteLabelRow>
                  <StyledLabel
                    htmlFor={`linkedin-conn-note-${instanceId}-${selectedPersonId}`}
                  >
                    {t`Personal note (optional)`}
                  </StyledLabel>
                  <StyledCharCount>
                    {`${note.length} / ${LINKEDIN_CONNECTION_NOTE_MAX_LENGTH}`}
                  </StyledCharCount>
                </StyledNoteLabelRow>
                <StyledTextarea
                  id={`linkedin-conn-note-${instanceId}-${selectedPersonId}`}
                  maxLength={LINKEDIN_CONNECTION_NOTE_MAX_LENGTH}
                  placeholder={t`Add an optional note to your connection request...`}
                  value={note}
                  disabled={loading}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
              <StyledFooter>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={loading}
                  onClick={() => closeDialog(modalId)}
                >
                  {t`Cancel`}
                </Button>
                <Button
                  variant="solid"
                  color="accent"
                  size="sm"
                  startIcon={<IconUserPlus />}
                  loading={loading}
                  disabled={loading || !isNonEmptyString(effectiveChannelId)}
                  onClick={handleSubmit}
                >
                  {t`Send invitation`}
                </Button>
              </StyledFooter>
            </StyledModalBody>
          </Dialog.Popup>
        )}
      </DialogInstance>
    </>
  );
};
