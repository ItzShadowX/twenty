import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: UI_IDS.connectionSettingsMenuItem,
  frontComponentUniversalIdentifier: UI_IDS.connectionFrontComponent,
  title: 'Connection',
  slug: 'connection',
  scope: 'WORKSPACE',
  icon: 'IconPlug',
  position: 10,
});
