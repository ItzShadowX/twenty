import { defineSettingsMenuItem } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: UI_IDS.automationSettingsMenuItem,
  frontComponentUniversalIdentifier: UI_IDS.automationFrontComponent,
  title: 'Automation',
  slug: 'automation',
  scope: 'WORKSPACE',
  icon: 'IconSettingsAutomation',
  position: 15,
});
