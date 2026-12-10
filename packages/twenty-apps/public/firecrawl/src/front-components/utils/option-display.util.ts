import { type TagColor } from 'twenty-ui/primitives/data-display';

type SelectOption = { value: string; label: string; color: string };

export const getOptionDisplay = (
  options: readonly SelectOption[],
  value: string | null | undefined,
): { label: string; color: TagColor } | null => {
  const option = options.find((candidate) => candidate.value === value);

  return option
    ? { label: option.label, color: option.color as TagColor }
    : null;
};
