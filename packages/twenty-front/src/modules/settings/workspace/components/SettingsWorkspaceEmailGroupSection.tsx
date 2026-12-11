import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import {
  CommunicationChannelKind,
  MessageChannelType,
  SettingsPath,
} from 'twenty-shared/types';
import { Status } from 'twenty-ui/primitives/data-display';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { type MessageChannel } from '@/accounts/types/MessageChannel';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { SettingsSectionAnchor } from '@/settings/components/SettingsSectionAnchor';
import { SettingsWorkspaceEmailChannelConnectionStatusCell } from '@/settings/workspace/components/SettingsWorkspaceEmailChannelConnectionStatusCell';
import { SettingsWorkspaceEmailGroupSourceCell } from '@/settings/workspace/components/SettingsWorkspaceEmailGroupSourceCell';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_SECTION_IDS } from '@/settings/workspace/constants/SettingsCommunicationSectionIds';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { SettingsWorkspaceGroupedChannelTable } from '@/settings/workspace/rotation-groups/components/SettingsWorkspaceGroupedChannelTable';
import { useCommunicationRotationGroups } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroups';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const CHANNELS_SECTION =
  SETTINGS_COMMUNICATION_PAGE.tabs[SETTINGS_COMMUNICATION_TABS.TABS_IDS.EMAILS]
    .sections[SETTINGS_COMMUNICATION_SECTION_IDS.CHANNELS];

const StyledFallbackSource = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
`;

export const SettingsWorkspaceEmailGroupSection = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { channels } = useMyMessageChannels();
  const { rotationGroups } = useCommunicationRotationGroups(
    CommunicationChannelKind.EMAIL,
  );

  const emailGroupChannels = channels.filter(
    (channel) => channel.type === MessageChannelType.EMAIL_GROUP,
  );

  return (
    <SettingsSectionAnchor
      sectionId={SETTINGS_COMMUNICATION_SECTION_IDS.CHANNELS}
    >
      <SettingsWorkspaceGroupedChannelTable<MessageChannel>
        channelKind={CommunicationChannelKind.EMAIL}
        title={t(CHANNELS_SECTION.label)}
        description={t`Shared addresses the workspace sends and receives from`}
        primaryColumnLabel={t`Email`}
        statusColumnLabel={t`Connection`}
        channels={emailGroupChannels}
        rotationGroups={rotationGroups}
        renderChannelSource={(channel) => (
          <SettingsWorkspaceEmailGroupSourceCell item={channel} />
        )}
        renderChannelStatus={(channel) => (
          <SettingsWorkspaceEmailChannelConnectionStatusCell item={channel} />
        )}
        renderFallbackMemberSource={(member) => (
          <StyledFallbackSource>
            <Text weight="medium">{member.handle}</Text>
            <Text size="sm" color="tertiary">
              {t`Personal`}
            </Text>
          </StyledFallbackSource>
        )}
        renderFallbackMemberStatus={(member) => (
          <Status color={member.isHealthy ? 'green' : 'red'}>
            {member.isHealthy
              ? t`Connected`
              : (member.healthReason ?? t`Unhealthy`)}
          </Status>
        )}
        onChannelClick={(channel) =>
          navigateSettings(SettingsPath.EmailGroupChannelDetail, {
            messageChannelId: channel.id,
          })
        }
        onFallbackMemberClick={(member) =>
          navigateSettings(SettingsPath.AppPreferencesAccountDetail, {
            connectedAccountId: member.connectedAccountId,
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
            channelKind: CommunicationChannelKind.EMAIL,
          })
        }
        emptyStateDescription={t`Connect a shared email address to send and receive from the workspace.`}
        addChannelLabel={t`Add email channel`}
        onAddChannelClick={() =>
          navigateSettings(SettingsPath.NewEmailGroupChannel)
        }
      />
    </SettingsSectionAnchor>
  );
};
