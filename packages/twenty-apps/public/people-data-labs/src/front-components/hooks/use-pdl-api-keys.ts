import { useState } from 'react';
import {
  enqueueSnackbar,
  getApplicationVariable,
} from 'twenty-sdk/front-component';

import {
  PDL_API_KEY_ORDER_VARIABLE_NAME,
  PDL_API_KEY_SLOT_VARIABLE_NAMES,
} from 'src/constants/pdl-api-key-variable-names';
import { saveApplicationVariables } from 'src/front-components/utils/save-application-variables';
import { toPdlApiKeyHint } from 'src/front-components/utils/to-pdl-api-key-hint';
import { type PdlApiKeySlot } from 'src/types/pdl-api-key-slot';
import { getPdlApiKeySlotVariableName } from 'src/utils/get-pdl-api-key-slot-variable-name';
import { parsePdlApiKeyOrder } from 'src/utils/parse-pdl-api-key-order';

const toOrderUpdate = (apiKeySlots: PdlApiKeySlot[]) => ({
  key: PDL_API_KEY_ORDER_VARIABLE_NAME,
  value: JSON.stringify(apiKeySlots),
});

export const usePdlApiKeys = () => {
  const [apiKeySlots, setApiKeySlots] = useState(() =>
    parsePdlApiKeyOrder(
      getApplicationVariable(PDL_API_KEY_ORDER_VARIABLE_NAME),
    ),
  );
  const [isSaving, setIsSaving] = useState(false);
  const canAddApiKey =
    apiKeySlots.length < PDL_API_KEY_SLOT_VARIABLE_NAMES.length;

  const save = async (
    updates: { key: string; value: string }[],
    nextApiKeySlots: PdlApiKeySlot[],
  ): Promise<boolean> => {
    if (isSaving) {
      return false;
    }

    setIsSaving(true);

    try {
      await saveApplicationVariables(updates);
      setApiKeySlots(nextApiKeySlots);

      return true;
    } catch {
      await enqueueSnackbar({
        message: 'Could not update the API keys. Try again.',
        variant: 'error',
      });

      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const addApiKey = (apiKey: string) => {
    const usedSlots = new Set(apiKeySlots.map(({ slot }) => slot));
    const freeSlot = PDL_API_KEY_SLOT_VARIABLE_NAMES.findIndex(
      (_, index) => !usedSlots.has(index + 1),
    );

    if (freeSlot === -1) {
      return Promise.resolve(false);
    }

    const nextApiKeySlots = [
      ...apiKeySlots,
      { slot: freeSlot + 1, hint: toPdlApiKeyHint(apiKey) },
    ];

    // The key is written before the order so a failed save never lists an empty slot.
    return save(
      [
        { key: getPdlApiKeySlotVariableName(freeSlot + 1), value: apiKey },
        toOrderUpdate(nextApiKeySlots),
      ],
      nextApiKeySlots,
    );
  };

  const removeApiKey = (slot: number) => {
    const nextApiKeySlots = apiKeySlots.filter(
      (apiKeySlot) => apiKeySlot.slot !== slot,
    );

    return save(
      [
        toOrderUpdate(nextApiKeySlots),
        { key: getPdlApiKeySlotVariableName(slot), value: '' },
      ],
      nextApiKeySlots,
    );
  };

  const moveApiKey = (slot: number, direction: 'up' | 'down') => {
    const index = apiKeySlots.findIndex(
      (apiKeySlot) => apiKeySlot.slot === slot,
    );
    const targetIndex = direction === 'up' ? index - 1 : index + 1;

    if (index === -1 || targetIndex < 0 || targetIndex >= apiKeySlots.length) {
      return Promise.resolve(false);
    }

    const nextApiKeySlots = [...apiKeySlots];

    [nextApiKeySlots[index], nextApiKeySlots[targetIndex]] = [
      nextApiKeySlots[targetIndex],
      nextApiKeySlots[index],
    ];

    return save([toOrderUpdate(nextApiKeySlots)], nextApiKeySlots);
  };

  return {
    apiKeySlots,
    isSaving,
    canAddApiKey,
    addApiKey,
    removeApiKey,
    moveApiKey,
  };
};
