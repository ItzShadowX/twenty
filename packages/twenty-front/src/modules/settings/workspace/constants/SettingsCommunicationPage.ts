import { msg } from '@lingui/core/macro';
import { SettingsPath } from 'twenty-shared/types';
import { IconBrandLinkedin, IconMail, IconMessageCircle } from 'twenty-ui/icon';

import { type SettingsPageDefinition } from '@/settings/types/SettingsPageDefinition';
import { SETTINGS_COMMUNICATION_SECTION_IDS } from '@/settings/workspace/constants/SettingsCommunicationSectionIds';
import { SETTINGS_COMMUNICATION_TABS } from '@/settings/workspace/constants/SettingsCommunicationTabs';

export const SETTINGS_COMMUNICATION_PAGE = {
  path: SettingsPath.WorkspaceCommunications,
  label: msg`Communication`,
  Icon: IconMessageCircle,
  tabs: {
    [SETTINGS_COMMUNICATION_TABS.TABS_IDS.EMAILS]: {
      label: msg`Emails`,
      Icon: IconMail,
      sections: {
        [SETTINGS_COMMUNICATION_SECTION_IDS.CHANNELS]: {
          label: msg`Channels`,
          keywords: [msg`Shared inbox`],
        },
        [SETTINGS_COMMUNICATION_SECTION_IDS.EMAIL_ROTATION_GROUPS]: {
          label: msg`Rotation groups`,
          keywords: [msg`Rotation`, msg`Round robin`, msg`Inbox pool`],
        },
        [SETTINGS_COMMUNICATION_SECTION_IDS.SYNC]: {
          label: msg`Sync`,
          keywords: [msg`Internal emails`],
        },
        [SETTINGS_COMMUNICATION_SECTION_IDS.BLOCKLIST]: {
          label: msg`Blocklist`,
        },
        [SETTINGS_COMMUNICATION_SECTION_IDS.TRACKING]: {
          label: msg`Tracking`,
          keywords: [msg`Track opens`, msg`Track link clicks`],
        },
        [SETTINGS_COMMUNICATION_SECTION_IDS.UNSUBSCRIBE]: {
          label: msg`Unsubscribe`,
          keywords: [msg`Opt-out`],
        },
      },
    },
    [SETTINGS_COMMUNICATION_TABS.TABS_IDS.LINKEDIN]: {
      label: msg`LinkedIn`,
      Icon: IconBrandLinkedin,
      sections: {
        [SETTINGS_COMMUNICATION_SECTION_IDS.LINKEDIN_ACCOUNTS]: {
          label: msg`LinkedIn Accounts`,
          keywords: [msg`LinkedIn`, msg`DM`, msg`Session`],
        },
        [SETTINGS_COMMUNICATION_SECTION_IDS.LINKEDIN_ROTATION_GROUPS]: {
          label: msg`Rotation groups`,
          keywords: [msg`Rotation`, msg`Round robin`, msg`LinkedIn pool`],
        },
      },
    },
  },
} as const satisfies SettingsPageDefinition;
