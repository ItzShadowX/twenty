import { defineUninstallLogicFunction } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { getCustomTargets } from 'src/utils/target-registry';
import { removeVerificationFields } from 'src/utils/verification-fields-metadata';

export default defineUninstallLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.uninstall,
  name: 'reacher_uninstall',
  description:
    'Removes the email verification fields the app created on custom objects.',
  timeoutSeconds: 120,
  handler: async () => {
    const fieldIds = (await getCustomTargets()).flatMap(
      (target) => target.provisionedFieldIds,
    );

    return removeVerificationFields(fieldIds);
  },
});
