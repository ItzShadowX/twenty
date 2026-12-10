import { isNonEmptyString } from '@sniptt/guards';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import {
  type ExtractionEngine,
  type FirecrawlAutomationSettings,
} from 'src/types/firecrawl.types';

const DEFAULT_REFRESH_INTERVAL_DAYS = 90;

const readBoolean = (name: string, fallback: boolean): boolean => {
  const raw = process.env[name]?.trim().toLowerCase();

  if (!isNonEmptyString(raw)) {
    return fallback;
  }

  return raw === 'true' || raw === '1' || raw === 'yes';
};

const readExtractionEngine = (): ExtractionEngine => {
  const raw = process.env[FIRECRAWL_VARIABLE_NAMES.extractionEngine]
    ?.trim()
    .toLowerCase();

  return raw === 'firecrawl' || raw === 'twenty' ? raw : 'auto';
};

const readRefreshIntervalDays = (): number => {
  const raw = process.env[FIRECRAWL_VARIABLE_NAMES.refreshIntervalDays];

  if (!isNonEmptyString(raw?.trim())) {
    return DEFAULT_REFRESH_INTERVAL_DAYS;
  }

  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed >= 0
    ? Math.min(Math.floor(parsed), 3650)
    : DEFAULT_REFRESH_INTERVAL_DAYS;
};

export const getAutomationSettings = (): FirecrawlAutomationSettings => {
  const webhookBaseUrl = process.env[FIRECRAWL_VARIABLE_NAMES.webhookBaseUrl]
    ?.trim()
    .replace(/\/+$/, '');

  return {
    extractionEngine: readExtractionEngine(),
    autoEnrichOnCreate: readBoolean(
      FIRECRAWL_VARIABLE_NAMES.autoEnrichOnCreate,
      true,
    ),
    refreshIntervalDays: readRefreshIntervalDays(),
    autoTrackPages: readBoolean(FIRECRAWL_VARIABLE_NAMES.autoTrackPages, false),
    newsMonitoring: readBoolean(FIRECRAWL_VARIABLE_NAMES.newsMonitoring, true),
    signalTasks: readBoolean(FIRECRAWL_VARIABLE_NAMES.signalTasks, false),
    discoverPeople: readBoolean(FIRECRAWL_VARIABLE_NAMES.discoverPeople, false),
    webhookBaseUrl: isNonEmptyString(webhookBaseUrl)
      ? webhookBaseUrl
      : undefined,
  };
};
