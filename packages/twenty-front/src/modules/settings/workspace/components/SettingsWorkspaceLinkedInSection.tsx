import { useLingui } from '@lingui/react/macro';
import { SettingsPath } from 'twenty-shared/types';

import { useLinkedInChannels } from '@/settings/accounts/hooks/useLinkedInChannels';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';
import { SettingsSectionAnchor } from '@/settings/components/SettingsSectionAnchor';
import { SettingsTableListSection } from '@/settings/components/SettingsTableListSection';
import { SettingsWorkspaceLinkedInSourceCell } from '@/settings/workspace/components/SettingsWorkspaceLinkedInSourceCell';
import { SettingsWorkspaceLinkedInStatusCell } from '@/settings/workspace/components/SettingsWorkspaceLinkedInStatusCell';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_SECTION_IDS } from '@/settings/workspace/constants/SettingsCommunicationSectionIds';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const LINKEDIN_SECTION =
  SETTINGS_COMMUNICATION_PAGE.tabs[
    SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN
  ].sections[SETTINGS_COMMUNICATION_SECTION_IDS.LINKEDIN_ACCOUNTS];

export const SettingsWorkspaceLinkedInSection = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { channels } = useLinkedInChannels();

  return (
    <SettingsSectionAnchor
      sectionId={SETTINGS_COMMUNICATION_SECTION_IDS.LINKEDIN_ACCOUNTS}
    >
      <SettingsTableListSection<LinkedInChannel>
        title={t(LINKEDIN_SECTION.label)}
        description={t`Self-hosted LinkedIn DM accounts with encrypted session cookies, optional residential proxy routing, daily send caps, and automatic checkpoint protection`}
        items={channels}
        columns={[
          {
            label: t`Account`,
            Cell: SettingsWorkspaceLinkedInSourceCell,
          },
          {
            label: t`Status`,
            align: 'right',
            Cell: SettingsWorkspaceLinkedInStatusCell,
          },
        ]}
        gridAutoColumns="1fr 1fr"
        showRowChevron
        onRowClick={(channel) =>
          navigateSettings(SettingsPath.LinkedInChannelDetail, {
            messageChannelId: channel.id,
          })
        }
        footerButtonLabel={t`Add LinkedIn account`}
        onFooterButtonClick={() =>
          navigateSettings(SettingsPath.NewLinkedInChannel)
        }
      />
    </SettingsSectionAnchor>
  );
};
