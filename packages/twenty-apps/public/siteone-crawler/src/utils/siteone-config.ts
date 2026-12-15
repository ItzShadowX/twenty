import { isNonEmptyString } from '@sniptt/guards';

import { SITEONE_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { type SiteOneConfig } from 'src/types/siteone.types';

export const DEFAULT_SITEONE_API_URL = 'http://siteone-crawler:8080';

export const DEFAULT_SITEONE_CONFIG: SiteOneConfig = {
  apiUrl: DEFAULT_SITEONE_API_URL,
  maxUrls: 300,
  crawlsPerMinute: 2,
  autoAudit: false,
  refreshAfterDays: 30,
};

export const MIN_MAX_URLS = 10;
export const MAX_MAX_URLS = 2000;
const MAX_CRAWLS_PER_MINUTE = 60;
const MAX_REFRESH_AFTER_DAYS = 365;

type Environment = Record<string, string | undefined>;

const readInteger = (
  rawValue: string | undefined,
  { fallback, min, max }: { fallback: number; min: number; max: number },
): number => {
  const parsed = Number(rawValue);

  if (!isNonEmptyString(rawValue?.trim()) || !Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(Math.round(parsed), min), max);
};

const readBoolean = (rawValue: string | undefined, fallback: boolean) =>
  isNonEmptyString(rawValue?.trim())
    ? ['true', '1', 'yes'].includes(rawValue.trim().toLowerCase())
    : fallback;

export const normalizeApiUrl = (rawUrl: string | undefined): string => {
  const trimmed = (rawUrl ?? '').trim().replace(/\/+$/, '');

  return isNonEmptyString(trimmed) ? trimmed : DEFAULT_SITEONE_API_URL;
};

export const getSiteOneConfig = (
  environment: Environment = process.env,
): SiteOneConfig => {
  const apiToken = environment[SITEONE_VARIABLE_NAMES.apiToken]?.trim();

  return {
    apiUrl: normalizeApiUrl(environment[SITEONE_VARIABLE_NAMES.apiUrl]),
    apiToken: isNonEmptyString(apiToken) ? apiToken : undefined,
    maxUrls: readInteger(environment[SITEONE_VARIABLE_NAMES.maxUrls], {
      fallback: DEFAULT_SITEONE_CONFIG.maxUrls,
      min: MIN_MAX_URLS,
      max: MAX_MAX_URLS,
    }),
    crawlsPerMinute: readInteger(
      environment[SITEONE_VARIABLE_NAMES.crawlsPerMinute],
      {
        fallback: DEFAULT_SITEONE_CONFIG.crawlsPerMinute,
        min: 1,
        max: MAX_CRAWLS_PER_MINUTE,
      },
    ),
    autoAudit: readBoolean(
      environment[SITEONE_VARIABLE_NAMES.autoAudit],
      DEFAULT_SITEONE_CONFIG.autoAudit,
    ),
    refreshAfterDays: readInteger(
      environment[SITEONE_VARIABLE_NAMES.refreshAfterDays],
      {
        fallback: DEFAULT_SITEONE_CONFIG.refreshAfterDays,
        min: 0,
        max: MAX_REFRESH_AFTER_DAYS,
      },
    ),
  };
};
