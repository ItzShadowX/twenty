import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';
import { IconForbid, IconRefresh, type IconComponent } from 'twenty-ui/icon';

import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SETTINGS_COMMUNICATION_SECTION_IDS } from '@/settings/workspace/constants/SettingsCommunicationSectionIds';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';

const EMAILS_TAB =
  SETTINGS_COMMUNICATION_PAGE.tabs[SETTINGS_COMMUNICATION_TABS.TABS_IDS.EMAILS];

export type BuiltInAccountAppConfigurationLink = {
  id: string;
  title: MessageDescriptor;
  Icon: IconComponent;
  to: string;
};

export const getBuiltInAccountAppConfigurationLinks =
  (): BuiltInAccountAppConfigurationLink[] => [
    {
      id: SETTINGS_COMMUNICATION_SECTION_IDS.SYNC,
      title: EMAILS_TAB.sections[SETTINGS_COMMUNICATION_SECTION_IDS.SYNC].label,
      Icon: IconRefresh,
      to: getSettingsPath(
        SettingsPath.WorkspaceCommunications,
        undefined,
        undefined,
        `${SETTINGS_COMMUNICATION_TABS.TABS_IDS.EMAILS}/${SETTINGS_COMMUNICATION_SECTION_IDS.SYNC}`,
      ),
    },
    {
      id: 'blocklist',
      title: msg`Blocklist`,
      Icon: IconForbid,
      to: getSettingsPath(SettingsPath.WorkspaceBlocklist),
    },
  ];
