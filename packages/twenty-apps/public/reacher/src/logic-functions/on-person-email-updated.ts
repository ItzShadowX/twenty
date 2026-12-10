import {
  defineLogicFunction,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { handlePersonEmailUpdated } from 'src/logic-functions/handlers/person-event-handlers';

const PERSON = STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person;

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.onPersonEmailUpdated,
  name: 'reacher-on-person-email-updated',
  description:
    'Queues an email verification when the primary email of a Person changes and "Verify changed emails" is on.',
  timeoutSeconds: 30,
  handler: handlePersonEmailUpdated,
  eventTriggerSettings: {
    on: 'recordEvent',
    objectUniversalIdentifier: PERSON.universalIdentifier,
    action: 'updated',
    watchedFieldUniversalIdentifiers: [PERSON.fields.emails.universalIdentifier],
    batchMode: true,
  },
});
