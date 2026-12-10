import {
  defineLogicFunction,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handlePersonCreated } from 'src/logic-functions/handlers/person-event-handlers';

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.onPersonCreated,
  name: 'reacher-on-person-created',
  description:
    'Queues an email verification for new People when "Verify new records" is on.',
  timeoutSeconds: 30,
  handler: handlePersonCreated,
  eventTriggerSettings: {
    on: 'recordEvent',
    objectUniversalIdentifier:
      STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
    action: 'created',
    condition: 'not isEmpty(emails.primaryEmail)',
    batchMode: true,
  },
});
