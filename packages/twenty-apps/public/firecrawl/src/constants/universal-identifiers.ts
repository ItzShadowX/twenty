export const APP_DISPLAY_NAME = 'Firecrawl';
export const APP_DESCRIPTION =
  'Firecrawl web scraping, site mapping, crawling, and search integrated directly into Twenty objects, workflows, AI agents, and record pages.';

export const APPLICATION_UNIVERSAL_IDENTIFIER =
  '9a0d7241-9673-4fba-b067-f40f4c993583';

export const DEFAULT_ROLE_UNIVERSAL_IDENTIFIER =
  '177cb952-fb31-46c8-8d1e-f04117c6f43f';

export const FIRECRAWL_VARIABLE_NAMES = {
  baseUrl: 'FIRECRAWL_BASE_URL',
  apiKey: 'FIRECRAWL_API_KEY',
  onlyMainContent: 'FIRECRAWL_ONLY_MAIN_CONTENT',
  defaultCrawlLimit: 'FIRECRAWL_DEFAULT_CRAWL_LIMIT',
  timeoutMs: 'FIRECRAWL_TIMEOUT_MS',
} as const;

export const FIRECRAWL_VARIABLE_IDS = {
  baseUrl: '64414f68-085a-4571-afaa-b6322ee26a58',
  apiKey: 'd827e06b-7105-472d-8233-3634da5da692',
  onlyMainContent: '45007f54-23a1-40d8-ac78-fdb69b156768',
  defaultCrawlLimit: '6b919cef-5b5a-42a3-b34c-b1288c069ada',
  timeoutMs: 'b0a219e0-7f00-424d-8eb1-435e82f126d8',
} as const;

export const WEB_SCRAPE_OBJECT_ID = '2a95d3a5-25eb-4c60-9ecc-b9ee52eb3882';

export const WEB_SCRAPE_FIELD_IDS = {
  name: '6f4f33cb-6b0c-4a98-97fa-222939666f66',
  url: '9b4024ff-5c98-4580-b8b5-28d4ff247cd1',
  operation: 'd8a1b50a-17e2-41f3-87bc-6909eecaae45',
  status: '1fd57abe-793d-46f8-8883-bb028d295510',
  markdown: '90a27550-d748-47ec-8f4b-40af2ce223a9',
  summary: '8cf99692-1178-4a28-9392-9be49794286b',
  links: '526e3155-3d29-49d2-ad9a-8d04da3a6ddd',
  pageCount: '8934abfe-067b-4d65-b4d8-f93e7160aa1f',
  httpStatusCode: 'b4409499-d341-4fbd-a1c0-a2379deb0300',
  externalJobId: '029673ca-b3d9-4251-b567-f559cd3c574f',
  metadataJson: 'ff756fc1-5095-4da0-b934-d1829dea8f0e',
  errorMessage: '1546e128-e741-407d-91c2-793497c44175',
  scrapedAt: 'fc76fc87-fee1-49ea-90a7-6ab04e66aa0c',
} as const;

export const WEB_SCRAPE_OPERATION_OPTIONS = {
  SCRAPE: {
    id: '46f194c8-fe3e-47e5-a0bf-ee1918d8e19d',
    value: 'SCRAPE',
    label: 'Scrape',
    color: 'blue',
    position: 0,
  },
  CRAWL: {
    id: '72dbe983-3913-4729-870a-e248ccca3d1d',
    value: 'CRAWL',
    label: 'Crawl',
    color: 'purple',
    position: 1,
  },
  MAP: {
    id: '4f29130b-e396-40de-8282-02b205bf80e3',
    value: 'MAP',
    label: 'Map',
    color: 'turquoise',
    position: 2,
  },
  SEARCH: {
    id: 'be8cb539-ab36-42e4-9572-977dfee9fadb',
    value: 'SEARCH',
    label: 'Search',
    color: 'amber',
    position: 3,
  },
  ENRICH: {
    id: 'df8fde07-6f31-4b73-a7cc-4912234ab77b',
    value: 'ENRICH',
    label: 'Enrich',
    color: 'green',
    position: 4,
  },
} as const;

export const WEB_SCRAPE_STATUS_OPTIONS = {
  PENDING: {
    id: 'd35f7604-3ca0-4aac-887d-aaf99b77ca54',
    value: 'PENDING',
    label: 'Pending',
    color: 'gray',
    position: 0,
  },
  RUNNING: {
    id: 'ff5b3a7a-48f8-4407-9f2d-8ea5c4448899',
    value: 'RUNNING',
    label: 'Running',
    color: 'blue',
    position: 1,
  },
  COMPLETED: {
    id: '68e569be-1e86-4019-9d78-84adf3ab5d62',
    value: 'COMPLETED',
    label: 'Completed',
    color: 'green',
    position: 2,
  },
  FAILED: {
    id: '9aeb0f75-c414-43c4-9700-2bab59827e28',
    value: 'FAILED',
    label: 'Failed',
    color: 'red',
    position: 3,
  },
} as const;

export const RELATION_AND_STANDARD_FIELD_IDS = {
  companyOnWebScrape: '5512dc16-c1a7-465c-8ef7-71b9b8556f5e',
  webScrapesOnCompany: '2439fd71-fa9d-4b08-98ca-c18e34536f91',
  personOnWebScrape: '68d55c23-b2cf-4695-ae8f-bb045df0c49c',
  webScrapesOnPerson: 'fa9f404e-b242-40a7-bbd6-e82795b6fd01',
  companyFirecrawlSummary: '3269671c-054b-464d-8c6b-50f621db6358',
  companyFirecrawlLastScrapedAt: '5e9f7041-89cd-4148-9fd0-ce729c03fe0d',
} as const;

export const VIEW_AND_NAV_IDS = {
  webScrapesView: 'e12e6990-8c68-4676-bc95-b1a33fe448dd',
  viewFieldName: '626d8ffc-e57b-45b4-9ad7-724a4b397c2d',
  viewFieldOperation: '4eb0232a-fa99-4416-85d9-41018a4fa5b0',
  viewFieldStatus: 'ce9f9622-4b20-4d3c-9a9a-cf8ae0d7b6ed',
  viewFieldUrl: '17628c7c-c10b-422e-8b9e-9bfc627844fc',
  viewFieldCompany: 'c07545a7-a854-4ed0-8f89-e849f6c83c8e',
  viewFieldPageCount: 'e98abf7e-db98-4e14-82e1-a86553963b01',
  viewFieldScrapedAt: '52d99526-9332-4846-8e5a-19943b55daf2',
  webScrapesNavItem: '0f2b4a37-cff7-4d0b-b3d6-7381cf505779',
} as const;

export const LOGIC_FUNCTION_IDS = {
  scrape: 'af856af6-73ba-47b1-933a-c1f11449f98e',
  map: '07d142b9-54be-44ab-81f8-be5d3d3d80ad',
  crawl: 'adb72a8b-f24b-4d46-be7a-eed1bb9862d5',
  crawlStatus: 'ca745bf8-6dbc-484e-8566-0ab6dc3b8e4e',
  search: '32922eff-0cee-47bd-bfd0-2ae884bce06a',
  enrichCompany: '96a8c617-076a-435e-bf3e-261a8b298483',
  apiRoute: '7d9367cc-03dd-4ad8-93fa-2089c18ad519',
  healthCheck: 'f6a4a7f7-7b17-48e6-9859-b79040712543',
} as const;

export const UI_IDS = {
  workbenchFrontComponent: '9ab49504-7328-4506-81cf-804a174b9cce',
  settingsMenuItem: '84c1c036-1637-41a6-9eed-4231d4d3a364',
  connectionFrontComponent: '7c586f06-5597-46f6-9700-7b6a09154933',
  connectionSettingsMenuItem: 'be0fab8f-817a-447c-8c69-e428497213ad',
  companyPanelFrontComponent: '40825f67-a01e-4130-8b61-c5a89932f0f6',
  scrapeCompanyCommandMenuItem: '650845f6-fb16-4eb0-a549-15073322a3a0',
  companyTabFrontComponent: '3554c3c8-331f-4af7-a83a-2d9b45fbac99',
  companyRecordPageTab: '71e5ffb7-a90c-4fae-9d51-b1db49e6ae93',
  companyRecordPageTabWidget: '47b4c15a-f05d-4faf-9e4c-714e788da428',
  webScrapeViewerFrontComponent: '79e98303-ba0f-492d-979d-37f595e880f1',
  webScrapeRecordPageLayout: '401194f6-545a-489a-b1ba-5813df6831e9',
  webScrapeFieldsTab: '21d1def5-82f6-43e5-b520-116ca73f83df',
  webScrapeFieldsWidget: '517a2e5b-9e91-4039-b4e6-4291dc0f9fff',
  webScrapeContentTab: '1f072235-7a95-409b-a773-17556c1ef599',
  webScrapeContentWidget: '4236d904-a252-46d3-86b6-be70b0af2f9a',
  firecrawlResearchSkill: '1556ec57-fc0f-4534-ae65-f026fa6d80ab',
} as const;
