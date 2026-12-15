import { isNonEmptyString } from '@sniptt/guards';

import { PDL_API_KEY_ORDER_VARIABLE_NAME } from 'src/constants/pdl-api-key-variable-names';
import { PdlConfigError } from 'src/logic-functions/errors/pdl-config-error';
import { readServerPdlApiKeys } from 'src/logic-functions/utils/read-server-pdl-api-keys';
import { getPdlApiKeySlotVariableName } from 'src/utils/get-pdl-api-key-slot-variable-name';
import { parsePdlApiKeyOrder } from 'src/utils/parse-pdl-api-key-order';

const readWorkspacePdlApiKeys = (): string[] =>
  parsePdlApiKeyOrder(process.env[PDL_API_KEY_ORDER_VARIABLE_NAME])
    .map(({ slot }) => process.env[getPdlApiKeySlotVariableName(slot)]?.trim())
    .filter(isNonEmptyString);

export const getPdlApiKeys = (): string[] => {
  const workspaceApiKeys = readWorkspacePdlApiKeys();
  const apiKeys =
    workspaceApiKeys.length > 0 ? workspaceApiKeys : readServerPdlApiKeys();

  if (apiKeys.length === 0) {
    throw new PdlConfigError(
      'No People Data Labs API key is set. A workspace admin must add one in Settings -> Applications -> People Data Labs -> Settings.',
    );
  }

  return apiKeys;
};
