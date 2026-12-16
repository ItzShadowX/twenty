import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { getApplicationVariable } from 'twenty-sdk/front-component';
import { Field, Input } from 'twenty-ui/primitives/input';

type SettingsNumberFieldProps = {
  label: string;
  description: string;
  variableName: string;
  fallback: number;
  min: number;
  max?: number;
  disabled?: boolean;
  onSave: (updates: { key: string; value: string }[]) => Promise<boolean>;
};

const readSavedNumber = (variableName: string, fallback: number) => {
  const rawValue = getApplicationVariable(variableName)?.trim();
  const parsed = Number(rawValue);

  return isNonEmptyString(rawValue) && Number.isFinite(parsed)
    ? parsed
    : fallback;
};

export const SettingsNumberField = ({
  label,
  description,
  variableName,
  fallback,
  min,
  max = Number.MAX_SAFE_INTEGER,
  disabled,
  onSave,
}: SettingsNumberFieldProps) => {
  const [savedValue, setSavedValue] = useState(() =>
    readSavedNumber(variableName, fallback),
  );
  const [value, setValue] = useState(() => String(savedValue));

  const handleBlur = async () => {
    const parsed = Number(value.trim());
    const nextValue = Number.isFinite(parsed)
      ? Math.min(Math.max(Math.round(parsed), min), max)
      : savedValue;

    setValue(String(nextValue));

    if (
      nextValue !== savedValue &&
      (await onSave([{ key: variableName, value: String(nextValue) }]))
    ) {
      setSavedValue(nextValue);
    }
  };

  return (
    <Field.Root>
      <Field.Label>{label}</Field.Label>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onValueChange={setValue}
        onBlur={() => void handleBlur()}
        onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          }
        }}
      />
      <Field.Description>{description}</Field.Description>
    </Field.Root>
  );
};
