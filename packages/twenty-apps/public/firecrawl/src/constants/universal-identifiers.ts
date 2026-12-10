export const APP_DISPLAY_NAME = 'Firecrawl';
export const APP_DESCRIPTION =
  'Turns company websites into CRM data: structured company profiles, website change and news signals, people from team pages, and lookalike prospects, powered by Firecrawl.';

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
  extractionEngine: 'FIRECRAWL_EXTRACTION_ENGINE',
  autoEnrichOnCreate: 'FIRECRAWL_AUTO_ENRICH_ON_CREATE',
  refreshIntervalDays: 'FIRECRAWL_REFRESH_INTERVAL_DAYS',
  autoTrackPages: 'FIRECRAWL_AUTO_TRACK_PAGES',
  newsMonitoring: 'FIRECRAWL_NEWS_MONITORING',
  signalTasks: 'FIRECRAWL_SIGNAL_TASKS',
  discoverPeople: 'FIRECRAWL_DISCOVER_PEOPLE',
  webhookBaseUrl: 'FIRECRAWL_WEBHOOK_BASE_URL',
} as const;

export const FIRECRAWL_VARIABLE_IDS = {
  baseUrl: '64414f68-085a-4571-afaa-b6322ee26a58',
  apiKey: 'd827e06b-7105-472d-8233-3634da5da692',
  onlyMainContent: '45007f54-23a1-40d8-ac78-fdb69b156768',
  defaultCrawlLimit: '6b919cef-5b5a-42a3-b34c-b1288c069ada',
  timeoutMs: 'b0a219e0-7f00-424d-8eb1-435e82f126d8',
  extractionEngine: '6d3787a6-dda1-4c50-8698-719211b3f971',
  autoEnrichOnCreate: '9385f743-1e4f-4358-ba3f-1466057336af',
  refreshIntervalDays: '13a5a8ba-da94-42ea-9196-1eeef42af808',
  autoTrackPages: 'c239076a-2960-4233-8c83-9ff117c6e682',
  newsMonitoring: '1318e7a8-0cff-4f74-8aa7-5f0e8c6ee7fd',
  signalTasks: '0bc5e8f0-8ccc-4029-852e-fba24738ed6d',
  discoverPeople: '1a09af1b-d14f-4dba-93b5-8ef7abe09bc1',
  webhookBaseUrl: 'ef5ed65c-f805-4cdf-bd57-c484783845ae',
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
  PEOPLE: {
    id: '64d47a7d-359a-44e7-a000-b5f09e1c774d',
    value: 'PEOPLE',
    label: 'People discovery',
    color: 'pink',
    position: 5,
  },
  PROSPECT: {
    id: 'ab285530-2d14-4e33-86fe-107408d44baa',
    value: 'PROSPECT',
    label: 'Prospecting',
    color: 'orange',
    position: 6,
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

export const COMPANY_FIELD_IDS = {
  industry: 'f8e7e996-6688-4b4a-bda4-02f913f66f49',
  businessModel: '29dc5e05-7511-4bd4-8271-2e014ef72276',
  pricingModel: '583f5e7c-f8bd-4ab4-8af9-3cdabad94336',
  startingPrice: '394d34dc-daf2-4f68-9228-4fda88eee6ac',
  products: '6c0129aa-a4ab-4a89-ba3c-5a8ee11d6316',
  targetCustomers: 'c1816d80-9bf4-4b51-927e-25715f29879f',
  foundedYear: '0588d355-c8a8-4566-8b47-6960467950b5',
  employeeCount: 'd567465a-619a-4141-95a2-c144e47cb4a6',
  headquarters: '0effac44-8d69-4f72-a8a8-0ad405dfa85a',
  technologies: '8464ecb6-6c28-4f35-a4bf-89876e1dce00',
  openRoles: '0b718582-6034-4066-a439-fc7b7d8e5590',
  contactEmails: '53486dfb-c865-4696-af2c-e2e9d151b9c5',
  contactPhone: '795bf688-89e2-4150-a017-cdb459eb0321',
  enrichmentStatus: '394ebb5c-6d8c-4e4d-98f8-f67ad6feec61',
  enrichmentError: '6887b5e3-6936-4043-b0a0-775560520c10',
  prospectQuery: '3e284050-d9ce-47f2-951e-eb70697fd3b9',
  trackedPages: '20da9388-3eda-4f99-b17d-c99887965823',
  webSignals: 'e02fc4e8-3017-4023-b082-5aaf870c0aa8',
} as const;

export const PERSON_FIELD_IDS = {
  sourceUrl: '3ce708d6-636b-4481-9f0b-598bab021452',
  emailGuess: '793a5547-3563-4598-bc18-fc4f8eb43be6',
} as const;

export const BUSINESS_MODEL_OPTIONS = [
  {
    id: '56771e99-2f64-48d8-898e-c2cacaa2b96a',
    value: 'B2B',
    label: 'B2B',
    color: 'blue',
    position: 0,
  },
  {
    id: '08fb9a20-b0d7-4e1e-b981-ffc11335f65e',
    value: 'B2C',
    label: 'B2C',
    color: 'green',
    position: 1,
  },
  {
    id: '99ff18a3-9a04-4f74-a4d9-a57df69e5326',
    value: 'B2B_AND_B2C',
    label: 'B2B and B2C',
    color: 'turquoise',
    position: 2,
  },
  {
    id: 'f4f2e627-498e-4529-96d9-653c70ae9729',
    value: 'MARKETPLACE',
    label: 'Marketplace',
    color: 'purple',
    position: 3,
  },
  {
    id: '95b00d46-f99b-455d-812f-8a1c32942c9c',
    value: 'NON_PROFIT',
    label: 'Non-profit',
    color: 'pink',
    position: 4,
  },
  {
    id: '3789a8ed-d85b-472b-af53-ec2eaf430f76',
    value: 'PUBLIC_SECTOR',
    label: 'Public sector',
    color: 'gray',
    position: 5,
  },
  {
    id: '6e2eaf02-b546-4dea-a035-fc640e997a42',
    value: 'OTHER',
    label: 'Other',
    color: 'gray',
    position: 6,
  },
] as const;

export const PRICING_MODEL_OPTIONS = [
  {
    id: 'bb52863c-730f-4bfa-a0c9-99dff1d25fb2',
    value: 'FREE',
    label: 'Free',
    color: 'green',
    position: 0,
  },
  {
    id: '76322d68-baa6-4ecc-a323-f4a50c1e8d55',
    value: 'FREEMIUM',
    label: 'Freemium',
    color: 'turquoise',
    position: 1,
  },
  {
    id: '342469a5-4603-42a4-ae58-fe55b76dc640',
    value: 'SUBSCRIPTION',
    label: 'Subscription',
    color: 'blue',
    position: 2,
  },
  {
    id: 'f12e1d58-b451-4673-b50c-26b530c0522f',
    value: 'USAGE_BASED',
    label: 'Usage based',
    color: 'purple',
    position: 3,
  },
  {
    id: 'dfdefada-0912-4590-94eb-4e38723220ce',
    value: 'ONE_TIME',
    label: 'One-time purchase',
    color: 'orange',
    position: 4,
  },
  {
    id: 'c1cba0d8-df01-4e02-98c9-f55c58bf5dd5',
    value: 'CONTACT_SALES',
    label: 'Contact sales',
    color: 'red',
    position: 5,
  },
  {
    id: '27134432-584e-47bf-9c61-b177057c2e25',
    value: 'UNKNOWN',
    label: 'Unknown',
    color: 'gray',
    position: 6,
  },
] as const;

export const ENRICHMENT_STATUS_OPTIONS = [
  {
    id: '68d16b81-b9a6-40ca-9c11-86ae75e0164d',
    value: 'QUEUED',
    label: 'Queued',
    color: 'gray',
    position: 0,
  },
  {
    id: 'b54dd1ac-d7b5-490b-99a8-120011040f11',
    value: 'RUNNING',
    label: 'Running',
    color: 'blue',
    position: 1,
  },
  {
    id: '21eeaea7-aa95-4c50-adfb-908a4225f82f',
    value: 'COMPLETED',
    label: 'Completed',
    color: 'green',
    position: 2,
  },
  {
    id: '1b6f5bb0-790b-4bbf-8bfa-15605a0c7129',
    value: 'FAILED',
    label: 'Failed',
    color: 'red',
    position: 3,
  },
] as const;

export const TRACKED_PAGE_OBJECT_ID = '99c08d21-1e18-4399-bbe6-402487fdfa01';

export const TRACKED_PAGE_FIELD_IDS = {
  name: '5ec83ebf-6afc-4598-bb67-ac3469382add',
  url: '58deaccb-c2ff-4761-b221-f893a88a81fd',
  pageType: '51d9609f-4dbc-443f-8d48-d968e898e262',
  isActive: 'e6e50dee-3a0c-48ff-beaa-3fbfb0740849',
  checkFrequency: '26509164-6622-40e7-a815-3de24b015689',
  checkStatus: 'fb0e716e-850c-4544-9ca4-c097fb4825b8',
  nextCheckAt: '5e71a2a5-1079-48d4-8da4-a2603df116fa',
  lastCheckedAt: '63640a90-3745-4560-a858-1546e31a2cc0',
  lastChangedAt: '57933f6c-ff45-4838-86c3-9051c94c810c',
  lastChangeSummary: 'c37bfe5e-36a5-4c8d-b704-6ffb470bc490',
  changeCount: 'e4e8a362-e11d-4245-9ccf-72c0225a43d9',
  contentHash: '6239e6b2-e181-48ae-8e53-42a9ba9e7c72',
  snapshot: '71d7bb72-279f-42ae-85ef-8a11b3546018',
  lastError: '75d9f674-3ee0-4bbd-bd4a-4b5e971da153',
  company: 'd336eea1-fb1d-494f-bd1d-7f68137c99b5',
  webSignals: '9e51209c-8fd2-4138-8ac6-53f934f1798e',
} as const;

export const TRACKED_PAGE_TYPE_OPTIONS = [
  {
    id: '6e754ebb-ddd3-4899-a03b-8a0dcc10a655',
    value: 'HOMEPAGE',
    label: 'Homepage',
    color: 'gray',
    position: 0,
  },
  {
    id: 'c5f2f127-8f15-47ea-a2e6-c0efc63e2dcb',
    value: 'PRICING',
    label: 'Pricing',
    color: 'green',
    position: 1,
  },
  {
    id: 'fbd5140f-7e63-4210-92bc-db47f97a5389',
    value: 'CAREERS',
    label: 'Careers',
    color: 'blue',
    position: 2,
  },
  {
    id: 'cef1b53f-51d9-484d-9615-7c30ffa27b3b',
    value: 'BLOG',
    label: 'Blog',
    color: 'purple',
    position: 3,
  },
  {
    id: 'a1e147b5-1bfe-47db-a792-74c53f119b20',
    value: 'NEWS',
    label: 'Newsroom',
    color: 'orange',
    position: 4,
  },
  {
    id: '03d54d33-64d8-4ce0-ba0d-bbcc4a43a970',
    value: 'CHANGELOG',
    label: 'Changelog',
    color: 'turquoise',
    position: 5,
  },
  {
    id: 'df16baff-cbe6-462b-afd1-1ec7eea3fabb',
    value: 'PRODUCT',
    label: 'Product',
    color: 'pink',
    position: 6,
  },
  {
    id: '75186e13-dd2f-4908-927a-be9d4c3de042',
    value: 'TEAM',
    label: 'Team',
    color: 'yellow',
    position: 7,
  },
  {
    id: '1eb9c464-8c13-4b5f-808f-9a67f04b20c9',
    value: 'OTHER',
    label: 'Other',
    color: 'gray',
    position: 8,
  },
] as const;

export const CHECK_FREQUENCY_OPTIONS = [
  {
    id: '2febfe86-0cd7-482b-a078-c6bde1df528a',
    value: 'DAILY',
    label: 'Daily',
    color: 'red',
    position: 0,
  },
  {
    id: 'cdc0820f-b2b5-47b6-a27c-6fc7a68cf1db',
    value: 'WEEKLY',
    label: 'Weekly',
    color: 'blue',
    position: 1,
  },
  {
    id: 'a0e25b53-e4e7-4761-8fec-3414724dfce5',
    value: 'MONTHLY',
    label: 'Monthly',
    color: 'gray',
    position: 2,
  },
] as const;

export const CHECK_STATUS_OPTIONS = [
  {
    id: 'fc8db2d3-62b9-4667-a59c-f0d2431bb4bd',
    value: 'PENDING',
    label: 'Pending',
    color: 'gray',
    position: 0,
  },
  {
    id: '9cbbe10b-c49e-4888-8661-49994b43d96f',
    value: 'OK',
    label: 'OK',
    color: 'green',
    position: 1,
  },
  {
    id: '182ceff7-0a2a-451a-9857-626336f41e2a',
    value: 'ERROR',
    label: 'Error',
    color: 'red',
    position: 2,
  },
] as const;

export const WEB_SIGNAL_OBJECT_ID = '7d1acd08-1c1a-4422-ab55-fef6138976f8';

export const WEB_SIGNAL_FIELD_IDS = {
  name: 'b548b721-cbd1-4cd3-97c8-89341f3c04f2',
  signalType: '59bcbb8c-a677-4272-9887-738f56a8d476',
  importance: 'e8cbaf74-12c9-4986-a63b-f510e9297c64',
  summary: 'c3832c6b-229e-49ad-a9f9-0437b04cfc11',
  details: 'cb16f184-ad8a-4c16-abea-6b95f1102132',
  sourceUrl: 'dd4b0878-5482-414f-9827-638caeca2460',
  detectedAt: 'e03f704d-af8d-476a-ba23-688158a9e113',
  company: 'ce9162ba-0681-42ca-8631-02da9464bd86',
  trackedPage: '55dddb64-1a64-4884-bb84-b9544ea1cd09',
} as const;

export const WEB_SIGNAL_TYPE_OPTIONS = [
  {
    id: '55ec27c8-0738-485c-ae6c-7834623afec3',
    value: 'PRICING_CHANGE',
    label: 'Pricing change',
    color: 'green',
    position: 0,
  },
  {
    id: '6fa9f495-05db-4329-9dc5-da2f86e3356a',
    value: 'HIRING_CHANGE',
    label: 'Hiring change',
    color: 'blue',
    position: 1,
  },
  {
    id: 'e846cc98-9914-4539-a331-bfadeba46fdd',
    value: 'PRODUCT_LAUNCH',
    label: 'Product launch',
    color: 'purple',
    position: 2,
  },
  {
    id: '509ab005-ebfc-4265-a8af-406404f7f193',
    value: 'FUNDING',
    label: 'Funding',
    color: 'orange',
    position: 3,
  },
  {
    id: '0f6db003-1fc3-4489-8873-45c221bf70fc',
    value: 'LEADERSHIP_CHANGE',
    label: 'Leadership change',
    color: 'pink',
    position: 4,
  },
  {
    id: '5e80a55b-b657-46b6-be8e-798da71bd52e',
    value: 'PARTNERSHIP',
    label: 'Partnership',
    color: 'turquoise',
    position: 5,
  },
  {
    id: 'f856bc44-93bf-4e0e-b07c-91d14a9d1094',
    value: 'ACQUISITION',
    label: 'Acquisition',
    color: 'red',
    position: 6,
  },
  {
    id: 'd27d3bc0-7c5c-4b20-9270-c171fa160e0f',
    value: 'NEWS',
    label: 'News',
    color: 'yellow',
    position: 7,
  },
  {
    id: '2639a919-0750-438d-b5d0-eb98df9674cc',
    value: 'CONTENT_CHANGE',
    label: 'Content change',
    color: 'gray',
    position: 8,
  },
] as const;

export const WEB_SIGNAL_IMPORTANCE_OPTIONS = [
  {
    id: '184e9d19-0cfe-42f6-a972-e64ee0c3063d',
    value: 'HIGH',
    label: 'High',
    color: 'red',
    position: 0,
  },
  {
    id: 'b92d96d6-d793-416f-b711-8d09646f7bfb',
    value: 'MEDIUM',
    label: 'Medium',
    color: 'orange',
    position: 1,
  },
  {
    id: '9f7b4423-3fe3-4279-9dbb-17c59acc44b5',
    value: 'LOW',
    label: 'Low',
    color: 'gray',
    position: 2,
  },
] as const;

export const TIMELINE_ACTIVITY_TYPE_IDS = {
  webSignalDetected: '679e7d3c-e093-44f8-9f67-7b8fb96b99c8',
} as const;

export const VIEW_AND_NAV_IDS = {
  webScrapesView: 'e12e6990-8c68-4676-bc95-b1a33fe448dd',
  webScrapesNavItem: 'c3073a75-c33d-4d3d-8b63-a8e26380e0a8',
  viewFieldName: '626d8ffc-e57b-45b4-9ad7-724a4b397c2d',
  viewFieldOperation: '4eb0232a-fa99-4416-85d9-41018a4fa5b0',
  viewFieldStatus: 'ce9f9622-4b20-4d3c-9a9a-cf8ae0d7b6ed',
  viewFieldUrl: '17628c7c-c10b-422e-8b9e-9bfc627844fc',
  viewFieldCompany: 'c07545a7-a854-4ed0-8f89-e849f6c83c8e',
  viewFieldPageCount: 'e98abf7e-db98-4e14-82e1-a86553963b01',
  viewFieldScrapedAt: '52d99526-9332-4846-8e5a-19943b55daf2',
  webSignalsView: '55cf6a27-f5ca-4752-979d-00fb988b1fe0',
  webSignalsNavItem: 'a72cecb9-d72e-40bb-86ba-ba57b4a00ce7',
  webSignalsViewFieldName: 'c0730f36-cf83-47c9-9d19-29fda1583680',
  webSignalsViewFieldType: 'fa29f446-1fc2-4f6a-b403-7684b9e2992b',
  webSignalsViewFieldImportance: '0c40b751-4744-4932-bdf5-296cbe6f51ea',
  webSignalsViewFieldCompany: 'd58b6d75-a837-4985-bd97-6ed662b8e6ed',
  webSignalsViewFieldSummary: 'af826e59-9006-47b1-8b21-35a75df6530f',
  webSignalsViewFieldDetectedAt: 'fcb09054-4115-4413-a2fc-bceb14a0906a',
  trackedPagesView: '8c39c7bb-29c6-4062-9001-d4aa00a4402b',
  trackedPagesViewFieldName: '46261c63-a2e9-4127-a094-034123ad3a8d',
  trackedPagesViewFieldType: '8eaba966-0829-437e-b815-653e6490358c',
  trackedPagesViewFieldCompany: '7b90d094-b51a-4689-950b-ba9489b17011',
  trackedPagesViewFieldUrl: '286ce5cd-6d76-4c38-87f7-382cfc07a9fc',
  trackedPagesViewFieldActive: 'b4f5c5ff-5977-45aa-8081-ae2b56b0870e',
  trackedPagesViewFieldLastChangedAt: '6c67639c-9e17-458f-9b76-e26f960a2f96',
  trackedPagesViewFieldCheckStatus: '5cb92aef-9da5-4d6b-8bbe-f81329b2c937',
} as const;

export const LOGIC_FUNCTION_IDS = {
  scrape: 'af856af6-73ba-47b1-933a-c1f11449f98e',
  map: '07d142b9-54be-44ab-81f8-be5d3d3d80ad',
  crawl: 'adb72a8b-f24b-4d46-be7a-eed1bb9862d5',
  crawlStatus: 'ca745bf8-6dbc-484e-8566-0ab6dc3b8e4e',
  search: '32922eff-0cee-47bd-bfd0-2ae884bce06a',
  enrichCompany: '96a8c617-076a-435e-bf3e-261a8b298483',
  apiRoute: '7d9367cc-03dd-4ad8-93fa-2089c18ad519',
  enrichOnCompanyCreated: '62a5964b-2dd6-4de0-82c0-94d5ee4e5f9c',
  enrichOnCompanyDomainUpdated: '8dded8a4-088e-4ac0-b8db-75385e29fd86',
  dailyMaintenance: '3135719e-1e8d-4d09-b0ca-880ef1e2ccbe',
  processFirecrawlJob: '30c93ee8-8cd8-4ccb-97de-017cddd3912c',
  firecrawlWebhook: 'cf9ff12f-d850-4cfc-920c-2a3f8bf07923',
  findPeople: '7c3647fb-ad30-40ce-aa3d-327f73969349',
  findCompanies: 'aaa522b8-d6b0-497d-8aea-843cf8d5ff46',
  watchCompany: 'd38a9ab2-88aa-421c-af66-60138258680b',
  scanCompanyNews: 'bca39e61-5a62-4744-a0e0-998569e2249a',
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
  automationFrontComponent: '92a14f72-3572-4b8d-af96-19feaa2888c2',
  automationSettingsMenuItem: 'a0bdc2b0-323a-41b2-bd09-4a4d91568c5e',
  findCompaniesFrontComponent: '53e467bd-dd09-4500-a675-273be32c3c2d',
  findCompaniesCommandMenuItem: '4e9247c9-757c-4664-9bfe-386f07a047da',
} as const;
