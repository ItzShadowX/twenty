import { defineFrontComponent } from 'twenty-sdk/define';

import {
  PDL_FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS,
  PDL_LOGIC_FUNCTION_CONSTANTS,
} from 'src/constants/universal-identifiers';
import { EnrichCommand } from 'src/front-components/components/enrich-command';

const Enrich = () => (
  <EnrichCommand
    path={PDL_LOGIC_FUNCTION_CONSTANTS.enrichPeople.path}
    recordsLabel={{ singular: 'person', plural: 'people' }}
    confirmTitle="Enrich people?"
  />
);

export default defineFrontComponent({
  universalIdentifier: PDL_FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS.enrichPeople,
  name: 'enrich-people-effect',
  description: 'Enrich people effect',
  component: Enrich,
  isHeadless: true,
});
