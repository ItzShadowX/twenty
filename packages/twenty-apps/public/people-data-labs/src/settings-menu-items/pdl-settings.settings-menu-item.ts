import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { PDL_SETTINGS_UNIVERSAL_IDENTIFIERS } from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: PDL_SETTINGS_UNIVERSAL_IDENTIFIERS.settingsMenuItem,
  frontComponentUniversalIdentifier:
    PDL_SETTINGS_UNIVERSAL_IDENTIFIERS.frontComponent,
  title: 'Settings',
  slug: 'settings',
  scope: 'WORKSPACE',
  icon: 'IconPlug',
  position: 10,
});
