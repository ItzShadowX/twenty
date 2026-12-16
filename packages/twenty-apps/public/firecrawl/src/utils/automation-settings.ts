import { isNonEmptyString } from '@sniptt/guards';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { type FirecrawlAutomationSettings } from 'src/types/firecrawl.types';

const readBoolean = (name: string, fallback: boolean): boolean => {
  const raw = process.env[name]?.trim().toLowerCase();

  if (!isNonEmptyString(raw)) {
    return fallback;
  }

  return raw === 'true' || raw === '1' || raw === 'yes';
};

export const FIRECRAWL_LIMIT_DEFAULTS = {
  refreshIntervalDays: 90,
  enrichmentsPerMinute: 6,
  refreshesPerDay: 100,
  newsScansPerDay: 50,
  pageChecksPerDay: 1_000,
  watchSetupsPerMinute: 12,
  newsScansPerMinute: 4,
  jobTimeLimitMinutes: 120,
} as const;

type FirecrawlLimit = keyof typeof FIRECRAWL_LIMIT_DEFAULTS;

export const FIRECRAWL_LIMIT_MINIMUMS: Record<FirecrawlLimit, number> = {
  refreshIntervalDays: 0,
  enrichmentsPerMinute: 0,
  refreshesPerDay: 1,
  newsScansPerDay: 1,
  pageChecksPerDay: 1,
  watchSetupsPerMinute: 0,
  newsScansPerMinute: 0,
  jobTimeLimitMinutes: 1,
};

export const getFirecrawlLimit = (limit: FirecrawlLimit): number => {
  const raw = process.env[FIRECRAWL_VARIABLE_NAMES[limit]]?.trim();
  const parsed = isNonEmptyString(raw) ? Number(raw) : Number.NaN;

  return Number.isFinite(parsed)
    ? Math.max(Math.round(parsed), FIRECRAWL_LIMIT_MINIMUMS[limit])
    : FIRECRAWL_LIMIT_DEFAULTS[limit];
};

export const getRefreshIntervalDays = (): number =>
  getFirecrawlLimit('refreshIntervalDays');

export const getStaggerMs = (
  limit: 'enrichmentsPerMinute' | 'watchSetupsPerMinute' | 'newsScansPerMinute',
): number => {
  const perMinute = getFirecrawlLimit(limit);

  return perMinute > 0 ? Math.round(60_000 / perMinute) : 0;
};

export const getEnrichStaggerMs = (): number =>
  getStaggerMs('enrichmentsPerMinute');

export const getAutomationSettings = (): FirecrawlAutomationSettings => ({
  autoEnrichOnCreate: readBoolean(
    FIRECRAWL_VARIABLE_NAMES.autoEnrichOnCreate,
    true,
  ),
  autoTrackPages: readBoolean(FIRECRAWL_VARIABLE_NAMES.autoTrackPages, false),
  newsMonitoring: readBoolean(FIRECRAWL_VARIABLE_NAMES.newsMonitoring, true),
  signalTasks: readBoolean(FIRECRAWL_VARIABLE_NAMES.signalTasks, false),
  discoverPeople: readBoolean(FIRECRAWL_VARIABLE_NAMES.discoverPeople, false),
});
