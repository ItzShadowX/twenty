import { useId, useState } from 'react';
import { isDefined } from 'twenty-sdk/utils';
import { IconBox, IconUser } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Button, Select, Switch } from 'twenty-ui/primitives/input';

import { SettingsCardSeparator } from 'src/front-components/components/settings-card-separator';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { type ObjectVerificationSummary } from 'src/types/verification.types';

type ReacherObjectRowProps = {
  object: ObjectVerificationSummary;
  isBusy: boolean;
  divider: boolean;
  onEnable: (emailFieldName: string) => void;
  onDisable: () => void;
  onRemoveFields: () => void;
};

const describeObject = (
  object: ObjectVerificationSummary,
  emailFieldName: string,
) => {
  const emailFieldLabel =
    object.emailFields.find((field) => field.name === emailFieldName)?.label ??
    emailFieldName;

  if (object.isBuiltIn) {
    return `Fields included, using ${emailFieldLabel}.`;
  }

  if (object.isEnabled) {
    return `Verifying ${emailFieldLabel}.`;
  }

  return object.hasProvisionedFields
    ? 'Off. The verification fields are kept.'
    : 'Off. Turning it on adds the verification fields.';
};

export const ReacherObjectRow = ({
  object,
  isBusy,
  divider,
  onEnable,
  onDisable,
  onRemoveFields,
}: ReacherObjectRowProps) => {
  const switchId = useId();
  const [emailFieldName, setEmailFieldName] = useState(
    object.emailFieldName ?? object.emailFields[0]?.name ?? '',
  );
  const [isConfirmingRemoval, setIsConfirmingRemoval] = useState(false);
  const canPickEmailField =
    !object.isBuiltIn && !object.isEnabled && object.emailFields.length > 1;
  const canRemoveFields =
    !object.isBuiltIn && !object.isEnabled && object.hasProvisionedFields;

  const handleRemoveClick = () => {
    if (isConfirmingRemoval) {
      setIsConfirmingRemoval(false);
      onRemoveFields();

      return;
    }

    setIsConfirmingRemoval(true);
  };

  return (
    <>
      <SettingsOptionCardContent
        Icon={object.isBuiltIn ? IconUser : IconBox}
        title={<label htmlFor={switchId}>{object.labelPlural}</label>}
        description={describeObject(object, emailFieldName)}
      >
        {isBusy && <Loader />}
        {canPickEmailField && (
          <Select.Root<string>
            items={object.emailFields.map((field) => ({
              value: field.name,
              label: field.label,
            }))}
            value={emailFieldName}
            onValueChange={(value) => {
              if (isDefined(value)) {
                setEmailFieldName(value);
              }
            }}
          >
            <Select.Trigger size="sm" aria-label="Email field">
              <Select.Value />
              <Select.Icon />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner align="end" sideOffset={4} alignItemWithTrigger={false}>
                <Select.Popup>
                  {object.emailFields.map((field) => (
                    <Select.Item key={field.name} value={field.name}>
                      <Select.ItemText>{field.label}</Select.ItemText>
                      <Select.ItemIndicator />
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        )}
        {canRemoveFields && (
          <Button
            type="button"
            size="sm"
            variant={isConfirmingRemoval ? 'solid' : 'outline'}
            color={isConfirmingRemoval ? 'danger' : 'neutral'}
            disabled={isBusy}
            onClick={handleRemoveClick}
            onBlur={() => setIsConfirmingRemoval(false)}
          >
            {isConfirmingRemoval ? 'Confirm removal' : 'Remove fields'}
          </Button>
        )}
        {object.isBuiltIn ? (
          <Status color="green" weight="medium">
            Built in
          </Status>
        ) : (
          <Switch
            id={switchId}
            size="sm"
            checked={object.isEnabled}
            disabled={isBusy || emailFieldName === ''}
            onCheckedChange={(checked) =>
              checked ? onEnable(emailFieldName) : onDisable()
            }
          />
        )}
      </SettingsOptionCardContent>
      {divider && <SettingsCardSeparator />}
    </>
  );
};
