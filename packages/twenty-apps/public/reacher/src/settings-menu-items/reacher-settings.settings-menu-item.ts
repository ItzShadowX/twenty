import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: UI_IDS.settingsMenuItem,
  frontComponentUniversalIdentifier: UI_IDS.settingsFrontComponent,
  title: 'Connection',
  slug: 'connection',
  scope: 'WORKSPACE',
  icon: 'IconPlug',
  position: 10,
});
