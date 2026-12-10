import { defineFrontComponent } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { ReacherSettings } from 'src/front-components/components/reacher-settings';

export default defineFrontComponent({
  universalIdentifier: UI_IDS.settingsFrontComponent,
  name: 'reacher-settings',
  description:
    'Reacher connection and the custom objects whose emails are verified.',
  component: ReacherSettings,
});
