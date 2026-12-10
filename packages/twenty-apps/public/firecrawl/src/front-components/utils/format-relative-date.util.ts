const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat('en', {
  numeric: 'auto',
});

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

export const formatRelativeDate = (iso: string | null | undefined): string => {
  if (!iso) {
    return 'never';
  }

  const timestamp = new Date(iso).getTime();

  if (Number.isNaN(timestamp)) {
    return iso;
  }

  const elapsedMs = timestamp - Date.now();

  for (const [unit, unitMs] of UNITS) {
    if (Math.abs(elapsedMs) >= unitMs) {
      return RELATIVE_TIME_FORMAT.format(Math.round(elapsedMs / unitMs), unit);
    }
  }

  return 'just now';
};
