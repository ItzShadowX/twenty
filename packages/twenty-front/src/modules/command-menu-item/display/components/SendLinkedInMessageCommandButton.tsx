import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { useContext } from 'react';
import {
  ConnectedAccountProvider,
  SettingsPath,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { IconBrandLinkedin } from 'twenty-ui/icon';

import { CommandMenuContext } from '@/command-menu-item/contexts/CommandMenuContext';
import { CommandMenuButton } from '@/command-menu/components/CommandMenuButton';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { useOpenStartAppConversationInSidePanel } from '@/side-panel/hooks/useOpenStartAppConversationInSidePanel';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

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
  const { commandMenuContextApi, isInPreviewMode } =
    useContext(CommandMenuContext);
  const {
    channels,
    loading: channelsLoading,
    hasLoaded: channelsHasLoaded,
  } = useMyMessageChannels();
  const { openStartAppConversationInSidePanel } =
    useOpenStartAppConversationInSidePanel();
  const { enqueueToast } = useToast();
  const navigateSettings = useNavigateSettings();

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

  if (!isSinglePersonSelected || !isNonEmptyString(selectedPersonId)) {
    return null;
  }

  const activeLinkedInChannel = channels.find(
    (channel) =>
      channel.connectedAccount?.provider ===
        ConnectedAccountProvider.LINKEDIN && channel.isSyncEnabled,
  );

  const handleClick = () => {
    if (channelsLoading && !channelsHasLoaded) {
      return;
    }

    if (!isDefined(activeLinkedInChannel)) {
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

    openStartAppConversationInSidePanel({
      messageChannelId: activeLinkedInChannel.id,
      personId: selectedPersonId,
      channelLabel: activeLinkedInChannel.displayName ?? t`LinkedIn`,
    });
  };

  const command = {
    key: 'send-linkedin-message',
    label: t`Send Message`,
    shortLabel: t`Send Message`,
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
    <CommandMenuButton
      command={command}
      onClick={handleClick}
      shouldHideLabel={shouldHideLabel}
    />
  );
};
