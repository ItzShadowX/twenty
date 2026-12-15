import { isNonEmptyString, isNumber, isObject } from '@sniptt/guards';

import { PDL_API_KEY_SLOT_VARIABLE_NAMES } from 'src/constants/pdl-api-key-variable-names';
import { type PdlApiKeySlot } from 'src/types/pdl-api-key-slot';

const isPdlApiKeySlot = (value: unknown): value is PdlApiKeySlot => {
  if (!isObject(value)) {
    return false;
  }

  const { slot, hint } = value as Record<string, unknown>;

  return (
    isNumber(slot) &&
    Number.isInteger(slot) &&
    slot >= 1 &&
    slot <= PDL_API_KEY_SLOT_VARIABLE_NAMES.length &&
    isNonEmptyString(hint)
  );
};

export const parsePdlApiKeyOrder = (
  rawValue: string | undefined,
): PdlApiKeySlot[] => {
  if (!isNonEmptyString(rawValue?.trim())) {
    return [];
  }

  try {
    const parsedValue: unknown = JSON.parse(rawValue as string);

    if (!Array.isArray(parsedValue)) {
      return [];
    }

    return parsedValue
      .filter(isPdlApiKeySlot)
      .filter(
        (apiKeySlot, index, apiKeySlots) =>
          apiKeySlots.findIndex(({ slot }) => slot === apiKeySlot.slot) ===
          index,
      );
  } catch {
    return [];
  }
};
