import { PDL_API_KEY_SLOT_VARIABLE_NAMES } from 'src/constants/pdl-api-key-variable-names';

export const getPdlApiKeySlotVariableName = (slot: number): string =>
  PDL_API_KEY_SLOT_VARIABLE_NAMES[slot - 1];
