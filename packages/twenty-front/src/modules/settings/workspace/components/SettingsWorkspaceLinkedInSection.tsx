import { useLingui } from '@lingui/react/macro';
import { CommunicationChannelKind, SettingsPath } from 'twenty-shared/types';

import { useLinkedInChannels } from '@/settings/accounts/hooks/useLinkedInChannels';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { SettingsSectionAnchor } from '@/settings/components/SettingsSectionAnchor';
import { SettingsWorkspaceLinkedInSourceCell } from '@/settings/workspace/components/SettingsWorkspaceLinkedInSourceCell';
import { SettingsWorkspaceLinkedInStatusCell } from '@/settings/workspace/components/SettingsWorkspaceLinkedInStatusCell';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_SECTION_IDS } from '@/settings/workspace/constants/SettingsCommunicationSectionIds';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { SettingsWorkspaceGroupedChannelTable } from '@/settings/workspace/rotation-groups/components/SettingsWorkspaceGroupedChannelTable';
import { useCommunicationRotationGroups } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroups';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const LINKEDIN_SECTION =
  SETTINGS_COMMUNICATION_PAGE.tabs[
    SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN
  ].sections[SETTINGS_COMMUNICATION_SECTION_IDS.LINKEDIN_ACCOUNTS];

export const SettingsWorkspaceLinkedInSection = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { channels } = useLinkedInChannels();
  const { rotationGroups } = useCommunicationRotationGroups(
    CommunicationChannelKind.LINKEDIN,
  );

  return (
    <SettingsSectionAnchor
      sectionId={SETTINGS_COMMUNICATION_SECTION_IDS.LINKEDIN_ACCOUNTS}
    >
      <SettingsWorkspaceGroupedChannelTable<LinkedInChannel>
        channelKind={CommunicationChannelKind.LINKEDIN}
        title={t(LINKEDIN_SECTION.label)}
        description={t`LinkedIn accounts the workspace messages from`}
        primaryColumnLabel={t`Account`}
        statusColumnLabel={t`Status`}
        channels={channels}
        rotationGroups={rotationGroups}
        renderChannelSource={(channel) => (
          <SettingsWorkspaceLinkedInSourceCell item={channel} />
        )}
        renderChannelStatus={(channel) => (
          <SettingsWorkspaceLinkedInStatusCell item={channel} />
        )}
        onChannelClick={(channel) =>
          navigateSettings(SettingsPath.LinkedInChannelDetail, {
            messageChannelId: channel.id,
          })
        }
        onRotationGroupClick={(group) =>
          navigateSettings(SettingsPath.CommunicationRotationGroupDetail, {
            rotationGroupId: group.id,
          })
        }
        addGroupLabel={t`Add rotation group`}
        onAddGroupClick={() =>
          navigateSettings(SettingsPath.NewCommunicationRotationGroup, {
            channelKind: CommunicationChannelKind.LINKEDIN,
          })
        }
        emptyStateDescription={t`Connect a LinkedIn account to sync DMs and send from the workspace.`}
        addChannelLabel={t`Add LinkedIn account`}
        onAddChannelClick={() =>
          navigateSettings(SettingsPath.NewLinkedInChannel)
        }
      />
    </SettingsSectionAnchor>
  );
};
