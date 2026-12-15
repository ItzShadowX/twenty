import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: UI_IDS.settingsMenuItem,
  frontComponentUniversalIdentifier: UI_IDS.settingsFrontComponent,
  title: 'Settings',
  slug: 'settings',
  scope: 'WORKSPACE',
  icon: 'IconSettings',
  position: 10,
});
