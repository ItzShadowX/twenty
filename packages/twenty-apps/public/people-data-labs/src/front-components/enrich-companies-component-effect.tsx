import { defineFrontComponent } from 'twenty-sdk/define';

import {
  PDL_FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS,
  PDL_LOGIC_FUNCTION_CONSTANTS,
} from 'src/constants/universal-identifiers';
import { EnrichCommand } from 'src/front-components/components/enrich-command';

const Enrich = () => (
  <EnrichCommand
    path={PDL_LOGIC_FUNCTION_CONSTANTS.enrichCompanies.path}
    recordsLabel={{ singular: 'company', plural: 'companies' }}
    confirmTitle="Enrich companies?"
  />
);

export default defineFrontComponent({
  universalIdentifier: PDL_FRONT_COMPONENT_UNIVERSAL_IDENTIFIERS.enrichCompanies,
  name: 'enrich-companies-effect',
  description: 'Enrich companies effect',
  component: Enrich,
  isHeadless: true,
});
