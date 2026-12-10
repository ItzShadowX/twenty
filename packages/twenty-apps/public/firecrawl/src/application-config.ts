import { defineApplication, FieldType } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
  FIRECRAWL_VARIABLE_IDS,
  FIRECRAWL_VARIABLE_NAMES,
} from 'src/constants/universal-identifiers';

export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  logo: 'public/firecrawl-logo.svg',
  author: 'Twenty',
  category: 'Enrichment',
  websiteUrl: 'https://docs.firecrawl.dev',
  applicationVariables: {
    [FIRECRAWL_VARIABLE_NAMES.baseUrl]: {
      universalIdentifier: FIRECRAWL_VARIABLE_IDS.baseUrl,
      label: 'Firecrawl API URL',
      description:
        'https://api.firecrawl.dev for Firecrawl Cloud, or the URL of your self-hosted instance.',
      type: FieldType.TEXT,
      isSecret: false,
      value: 'https://api.firecrawl.dev',
    },
    [FIRECRAWL_VARIABLE_NAMES.apiKey]: {
      universalIdentifier: FIRECRAWL_VARIABLE_IDS.apiKey,
      label: 'Firecrawl API key',
      description:
        'Required for Firecrawl Cloud. Optional for self-hosted instances without authentication.',
      type: FieldType.TEXT,
      isSecret: true,
    },
    [FIRECRAWL_VARIABLE_NAMES.onlyMainContent]: {
      universalIdentifier: FIRECRAWL_VARIABLE_IDS.onlyMainContent,
      label: 'Extract main content only',
      description:
        'Strip navigation bars, headers, and footers by default when scraping pages.',
      type: FieldType.BOOLEAN,
      isSecret: false,
      value: true,
    },
    [FIRECRAWL_VARIABLE_NAMES.defaultCrawlLimit]: {
      universalIdentifier: FIRECRAWL_VARIABLE_IDS.defaultCrawlLimit,
      label: 'Default crawl page limit',
      description:
        'Default maximum number of pages crawled when no explicit limit is specified (1-100).',
      type: FieldType.NUMBER,
      isSecret: false,
      value: 10,
    },
    [FIRECRAWL_VARIABLE_NAMES.timeoutMs]: {
      universalIdentifier: FIRECRAWL_VARIABLE_IDS.timeoutMs,
      label: 'Request timeout (ms)',
      description:
        'Maximum milliseconds to wait for a single Firecrawl API call (5000-120000).',
      type: FieldType.NUMBER,
      isSecret: false,
      value: 45000,
    },
  },
});
