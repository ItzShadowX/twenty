import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: UI_IDS.settingsMenuItem,
  frontComponentUniversalIdentifier: UI_IDS.workbenchFrontComponent,
  title: 'Firecrawl',
  slug: 'firecrawl',
  scope: 'WORKSPACE',
  icon: 'IconFlame',
  position: 10,
});
