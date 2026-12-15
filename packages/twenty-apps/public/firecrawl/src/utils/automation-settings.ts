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
