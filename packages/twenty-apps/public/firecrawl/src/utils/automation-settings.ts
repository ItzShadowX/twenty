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

const DEFAULT_REFRESH_INTERVAL_DAYS = 90;

export const getRefreshIntervalDays = (): number => {
  const raw = process.env[FIRECRAWL_VARIABLE_NAMES.refreshIntervalDays]?.trim();
  const days = isNonEmptyString(raw) ? Number(raw) : Number.NaN;

  return Number.isFinite(days) && days >= 0
    ? days
    : DEFAULT_REFRESH_INTERVAL_DAYS;
};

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
