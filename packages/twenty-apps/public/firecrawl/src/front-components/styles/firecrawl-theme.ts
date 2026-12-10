import { type CSSProperties, type SyntheticEvent } from 'react';

// Twenty theme tokens inlined as CSS variables so the Remote DOM bundle stays
// light, supports light/dark modes natively, and avoids UI package mocks.
export const theme = {
  spacing1: 'var(--t-spacing-1)',
  spacing2: 'var(--t-spacing-2)',
  spacing3: 'var(--t-spacing-3)',
  spacing4: 'var(--t-spacing-4)',
  spacing6: 'var(--t-spacing-6)',
  spacing8: 'var(--t-spacing-8)',
  bgPrimary: 'var(--t-background-primary)',
  bgSecondary: 'var(--t-background-secondary)',
  bgTertiary: 'var(--t-background-tertiary)',
  borderLight: 'var(--t-border-color-light)',
  borderMedium: 'var(--t-border-color-medium)',
  radiusSm: 'var(--t-border-radius-sm)',
  radiusMd: 'var(--t-border-radius-md)',
  fontPrimary: 'var(--t-font-color-primary)',
  fontSecondary: 'var(--t-font-color-secondary)',
  fontTertiary: 'var(--t-font-color-tertiary)',
  fontInverted: 'var(--t-font-color-inverted)',
  fontDanger: 'var(--t-font-color-danger)',
  fontFamily: 'var(--t-font-family)',
  codeFontFamily: 'var(--t-code-font-family)',
  sizeXs: 'var(--t-font-size-xs)',
  sizeSm: 'var(--t-font-size-sm)',
  sizeMd: 'var(--t-font-size-md)',
  sizeLg: 'var(--t-font-size-lg)',
  weightRegular: 'var(--t-font-weight-regular)',
  weightMedium: 'var(--t-font-weight-medium)',
  weightSemiBold: 'var(--t-font-weight-semi-bold)',
  blue: 'var(--t-color-blue)',
  green: 'var(--t-color-green)',
  red: 'var(--t-color-red)',
  orange: 'var(--t-color-orange)',
  gray: 'var(--t-color-gray)',
  accentMuted: 'var(--t-accent-accent4060)',
} as const;

export const readInputValue = (
  event: SyntheticEvent<HTMLElement>,
): string => {
  const evt = event as {
    detail?: { value?: string };
    target?: { value?: string };
  };

  return evt.detail?.value ?? evt.target?.value ?? '';
};

export const readCheckboxValue = (
  event: SyntheticEvent<HTMLElement>,
): boolean => {
  const evt = event as {
    detail?: { checked?: boolean };
    target?: { checked?: boolean };
  };

  return Boolean(evt.detail?.checked ?? evt.target?.checked);
};

export const sharedStyles: Record<string, CSSProperties> = {
  page: {
    fontFamily: theme.fontFamily,
    fontSize: theme.sizeMd,
    color: theme.fontPrimary,
    background: theme.bgPrimary,
    height: '100%',
    overflow: 'auto',
    boxSizing: 'border-box',
    padding: theme.spacing6,
  },
  card: {
    border: `1px solid ${theme.borderLight}`,
    borderRadius: theme.radiusMd,
    background: theme.bgPrimary,
    padding: theme.spacing4,
    marginBottom: theme.spacing4,
  },
  subtleCard: {
    border: `1px solid ${theme.borderLight}`,
    borderRadius: theme.radiusMd,
    background: theme.bgSecondary,
    padding: theme.spacing3,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing2,
    flexWrap: 'wrap',
  },
  rowBetween: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing2,
    flexWrap: 'wrap',
  },
  fieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing1,
    marginBottom: theme.spacing3,
  },
  label: {
    fontSize: theme.sizeXs,
    fontWeight: theme.weightSemiBold,
    color: theme.fontSecondary,
  },
  input: {
    height: theme.spacing8,
    padding: `0 ${theme.spacing3}`,
    border: `1px solid ${theme.borderMedium}`,
    borderRadius: theme.radiusSm,
    background: theme.bgSecondary,
    color: theme.fontPrimary,
    fontSize: theme.sizeSm,
    fontFamily: theme.fontFamily,
    width: '100%',
    boxSizing: 'border-box',
  },
  buttonPrimary: {
    height: theme.spacing8,
    padding: `0 ${theme.spacing3}`,
    borderRadius: theme.radiusSm,
    border: '1px solid transparent',
    background: theme.blue,
    color: theme.fontInverted,
    fontSize: theme.sizeSm,
    fontFamily: theme.fontFamily,
    fontWeight: theme.weightMedium,
    cursor: 'pointer',
  },
  buttonSecondary: {
    height: theme.spacing8,
    padding: `0 ${theme.spacing3}`,
    borderRadius: theme.radiusSm,
    border: `1px solid ${theme.borderMedium}`,
    background: theme.bgSecondary,
    color: theme.fontSecondary,
    fontSize: theme.sizeSm,
    fontFamily: theme.fontFamily,
    fontWeight: theme.weightMedium,
    cursor: 'pointer',
  },
  buttonDisabled: {
    opacity: 0.55,
    cursor: 'not-allowed',
  },
  pill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    padding: '2px 8px',
    borderRadius: '999px',
    fontSize: theme.sizeXs,
    fontWeight: theme.weightMedium,
    border: `1px solid ${theme.borderLight}`,
    background: theme.bgSecondary,
    color: theme.fontSecondary,
  },
  markdownPre: {
    fontFamily: theme.codeFontFamily,
    fontSize: theme.sizeXs,
    lineHeight: 1.55,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    background: theme.bgSecondary,
    border: `1px solid ${theme.borderLight}`,
    borderRadius: theme.radiusSm,
    padding: theme.spacing3,
    margin: 0,
    maxHeight: '420px',
    overflow: 'auto',
    color: theme.fontPrimary,
  },
  mutedText: {
    fontSize: theme.sizeSm,
    color: theme.fontTertiary,
    margin: 0,
  },
  link: {
    color: theme.blue,
    textDecoration: 'none',
    fontSize: theme.sizeSm,
    wordBreak: 'break-all',
  },
};

export const formatTimestamp = (iso?: string | null): string => {
  if (!iso) {
    return '—';
  }

  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
};
