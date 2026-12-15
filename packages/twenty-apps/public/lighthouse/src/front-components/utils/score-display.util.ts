import { themeCssVariables } from 'twenty-ui/theme';

export type ScoreBand = {
  label: string;
  color: 'green' | 'orange' | 'red' | 'gray';
  cssColor: string;
};

export const getScoreBand = (score: number | null | undefined): ScoreBand => {
  if (score === null || score === undefined) {
    return {
      label: 'No score',
      color: 'gray',
      cssColor: themeCssVariables.color.gray,
    };
  }

  if (score >= 90) {
    return {
      label: 'Good',
      color: 'green',
      cssColor: themeCssVariables.color.green,
    };
  }

  if (score >= 50) {
    return {
      label: 'Needs work',
      color: 'orange',
      cssColor: themeCssVariables.color.orange,
    };
  }

  return { label: 'Poor', color: 'red', cssColor: themeCssVariables.color.red };
};

export const getMetricBand = (
  value: number | null | undefined,
  { good, poor }: { good: number; poor: number },
): ScoreBand['color'] =>
  value === null || value === undefined
    ? 'gray'
    : value <= good
      ? 'green'
      : value <= poor
        ? 'orange'
        : 'red';

export const splitInsights = (insights: string | null | undefined): string[] =>
  (insights ?? '')
    .split('\n')
    .map((line) => line.replace(/^-\s*/, '').trim())
    .filter((line) => line.length > 0);
