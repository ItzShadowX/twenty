import styled from '@emotion/styled';
import { isNonEmptyString } from '@sniptt/guards';
import { useId, useState } from 'react';
import { Section } from 'twenty-ui/components/layout';
import { IconKey } from 'twenty-ui/icon';
import { Button, Field, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { PDL_API_KEY_SLOT_VARIABLE_NAMES } from 'src/constants/pdl-api-key-variable-names';
import { PdlApiKeyRow } from 'src/front-components/components/pdl-api-key-row';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { StyledSettingsSectionStack } from 'src/front-components/components/styled-settings-section-stack';
import { usePdlApiKeys } from 'src/front-components/hooks/use-pdl-api-keys';

const StyledAddKeyRow = styled.div`
  display: flex;
  gap: ${() => themeCssVariables.spacing[2]};

  & > :first-child {
    flex: 1;
    min-width: 0;
  }
`;

export const PdlApiKeysSection = () => {
  const inputId = useId();
  const {
    apiKeySlots,
    isSaving,
    canAddApiKey,
    addApiKey,
    removeApiKey,
    moveApiKey,
  } = usePdlApiKeys();
  const [newApiKey, setNewApiKey] = useState('');
  const trimmedNewApiKey = newApiKey.trim();

  const handleAdd = async () => {
    if (!isNonEmptyString(trimmedNewApiKey) || !canAddApiKey) {
      return;
    }

    if (await addApiKey(trimmedNewApiKey)) {
      setNewApiKey('');
    }
  };

  return (
    <Section.Root>
      <Section.Header
        title="API keys"
        description="Requests use the first key. When a key is rejected, out of credits or rate limited, the next one takes over."
      />
      <StyledSettingsSectionStack>
        <Card.Root fullWidth>
          {apiKeySlots.length === 0 ? (
            <SettingsOptionCardContent
              Icon={IconKey}
              title="No API keys added"
              description="Add a key to start enriching. Until then, the key set by your server admin is used, if any."
            />
          ) : (
            apiKeySlots.map((apiKeySlot, index) => (
              <PdlApiKeyRow
                key={apiKeySlot.slot}
                apiKeySlot={apiKeySlot}
                index={index}
                isLast={index === apiKeySlots.length - 1}
                disabled={isSaving}
                onMove={(direction) =>
                  void moveApiKey(apiKeySlot.slot, direction)
                }
                onRemove={() => void removeApiKey(apiKeySlot.slot)}
              />
            ))
          )}
        </Card.Root>
        <Field.Root>
          <Field.Label htmlFor={inputId}>Add API key</Field.Label>
          <StyledAddKeyRow>
            <Input
              id={inputId}
              type="password"
              autoComplete="off"
              placeholder="People Data Labs API key"
              value={newApiKey}
              disabled={!canAddApiKey}
              onValueChange={setNewApiKey}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void handleAdd();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              loading={isSaving}
              disabled={!canAddApiKey || !isNonEmptyString(trimmedNewApiKey)}
              onClick={() => void handleAdd()}
            >
              Add key
            </Button>
          </StyledAddKeyRow>
          <Field.Description>
            {canAddApiKey
              ? 'New keys go to the end of the list. Saved keys are never shown again.'
              : `You can add up to ${PDL_API_KEY_SLOT_VARIABLE_NAMES.length} keys. Remove one to add another.`}
          </Field.Description>
        </Field.Root>
      </StyledSettingsSectionStack>
    </Section.Root>
  );
};
