import { useState } from 'react';
import { LightIconButton } from 'twenty-ui/components/input';
import { IconArrowDown, IconArrowUp, IconKey, IconTrash } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

import { SettingsCardSeparator } from 'src/front-components/components/settings-card-separator';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { type PdlApiKeySlot } from 'src/types/pdl-api-key-slot';

type PdlApiKeyRowProps = {
  apiKeySlot: PdlApiKeySlot;
  index: number;
  isLast: boolean;
  disabled: boolean;
  onMove: (direction: 'up' | 'down') => void;
  onRemove: () => void;
};

export const PdlApiKeyRow = ({
  apiKeySlot,
  index,
  isLast,
  disabled,
  onMove,
  onRemove,
}: PdlApiKeyRowProps) => {
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const position = index + 1;

  return (
    <>
      <SettingsOptionCardContent
        Icon={IconKey}
        title={`Key ${position} · ${apiKeySlot.hint}`}
        description={
          index === 0
            ? 'Used first.'
            : `Used when key ${index} cannot serve a request.`
        }
      >
        <LightIconButton
          aria-label={`Move key ${position} up`}
          disabled={disabled || index === 0}
          onClick={() => onMove('up')}
        >
          <IconArrowUp />
        </LightIconButton>
        <LightIconButton
          aria-label={`Move key ${position} down`}
          disabled={disabled || isLast}
          onClick={() => onMove('down')}
        >
          <IconArrowDown />
        </LightIconButton>
        {isConfirmingRemoval ? (
          <Button
            type="button"
            size="sm"
            variant="solid"
            color="danger"
            disabled={disabled}
            autoFocus
            onClick={() => {
              setIsConfirmingRemoval(false);
              onRemove();
            }}
            onBlur={() => setIsConfirmingRemoval(false)}
          >
            Confirm removal
          </Button>
        ) : (
          <LightIconButton
            aria-label={`Remove key ${position}`}
            disabled={disabled}
            onClick={() => setIsConfirmingRemoval(true)}
          >
            <IconTrash />
          </LightIconButton>
        )}
      </SettingsOptionCardContent>
      {!isLast && <SettingsCardSeparator />}
    </>
  );
};
