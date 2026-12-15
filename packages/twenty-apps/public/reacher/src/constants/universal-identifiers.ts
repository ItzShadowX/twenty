export const APP_DISPLAY_NAME = 'Reacher';
export const APP_DESCRIPTION =
  'Verify email addresses on People and custom objects with a self-hosted or hosted Reacher instance.';

export const APPLICATION_UNIVERSAL_IDENTIFIER =
  'df9a5300-b1ad-4c16-88d0-4a4e55295592';

export const DEFAULT_ROLE_UNIVERSAL_IDENTIFIER =
  '0f4ee2a4-c660-44d7-80d4-74f111c9f3f6';

export const REACHER_VARIABLE_NAMES = {
  apiUrl: 'REACHER_API_URL',
  apiToken: 'REACHER_API_TOKEN',
  apiVersion: 'REACHER_API_VERSION',
  requestTimeoutMs: 'REACHER_REQUEST_TIMEOUT_MS',
  requestsPerMinute: 'REACHER_REQUESTS_PER_MINUTE',
  dailyLimit: 'REACHER_DAILY_LIMIT',
  verifyOnCreate: 'REACHER_VERIFY_ON_CREATE',
  verifyOnEmailChange: 'REACHER_VERIFY_ON_EMAIL_CHANGE',
  backfillEnabled: 'REACHER_BACKFILL_ENABLED',
  reverifyAfterDays: 'REACHER_REVERIFY_AFTER_DAYS',
  freshnessDays: 'REACHER_FRESHNESS_DAYS',
} as const;

export const REACHER_VARIABLE_IDS = {
  apiUrl: 'b8911699-1851-4cc4-9c7b-6afaed72709d',
  apiToken: '39c6f64a-c877-492f-9efc-0e787f3603df',
  apiVersion: '1911b319-48b1-4507-8b1e-0514276e74fa',
  requestTimeoutMs: '5d4fb699-1eff-43c8-993c-a3b57371a31d',
  requestsPerMinute: 'fbe2263a-f4de-439c-ace3-03f56c393db2',
  dailyLimit: '6fbfd980-ebcb-436f-9427-1eaa39ba3bc7',
  verifyOnCreate: 'c764b0ab-4134-449d-81fc-db1388712960',
  verifyOnEmailChange: 'd3f7a6ef-c1c3-48ed-93b8-ae82ed06ed47',
  backfillEnabled: '63de545e-5925-4114-8765-0f4026af8187',
  reverifyAfterDays: 'd3c4146d-ab1a-4d02-b02c-0c83020fbd0b',
  freshnessDays: 'ddb2a3ab-3334-40e5-b78e-4fe3d1f2879e',
} as const;

export const PERSON_FIELD_IDS = {
  status: 'abfefcd3-1c24-4f63-9b90-204c7b21fb56',
  reason: '4538538c-fc9e-4574-a359-e36bd3436ba6',
  details: '401004f1-7299-4dc0-9b07-a0002df04d15',
  checkedEmail: '389d3886-de1b-41b8-8650-feb4119ebbb0',
  lastCheckedAt: '56c9861b-e832-4254-a9e3-5094ac3586b2',
  isCatchAll: 'd0f9ef5e-4d90-4e69-b4ad-11301e4404b9',
  isDisposable: '8158ccb1-42e9-43e4-b5d6-26b4731f8e67',
  isRoleAccount: 'e5e4043b-3be3-42dc-b2ab-d5d170861648',
} as const;

export const PERSON_STATUS_OPTION_IDS = {
  SAFE: '2b13a0eb-7e8f-4bef-bd81-3dba1ba47450',
  RISKY: 'b6e2ceb1-869e-449e-9658-8e920f9d9685',
  INVALID: '0c49660a-31ba-4bc9-99a5-065ff7b90b8d',
  UNKNOWN: 'b2c180e0-bba0-4ecf-8048-2abb09d19419',
  PENDING: 'c6d7d4c8-6bec-443a-a49c-10b74bd483af',
  ERROR: 'a65ac718-b635-443a-87f1-c90428311676',
} as const;

export const LOGIC_FUNCTION_IDS = {
  onPersonCreated: 'f6a3ea57-332a-49fc-a3ce-1631fdc2855b',
  onPersonEmailUpdated: 'c4aecea8-fd69-40de-8448-a9408387a1c1',
  verifyRecordEmail: 'ee0e8d17-5505-4f1b-a6d5-3f864bce2ff8',
  verifyRecordsRoute: 'b3e4750a-8641-4af2-a418-28030e9009f1',
  verifySelectionPage: 'e8102318-01e8-4525-9f07-31273d74549f',
  settingsRoute: 'ff0d893b-6b52-4532-b1ef-64d9c9ef020e',
  verifyEmailTool: '67ed03e2-4b9a-48de-996c-7168b0c1da13',
  reverifySweep: 'ff29975c-b019-4e38-9c29-51cae8fdae09',
  customObjectSweep: '45a94695-7ae0-4116-b339-ecd567b08958',
  healthCheck: '92041b2e-b1fa-47e1-9f88-4f3e55b5721e',
  uninstall: '8a36bc2d-1e83-4635-82d8-f4e031270bdd',
} as const;

export const ROUTE_PATHS = {
  verifyRecords: '/reacher/verify',
  settings: '/reacher/settings',
} as const;

export const UI_IDS = {
  verifyCommandFrontComponent: '1c9fa3e2-c785-42df-89ef-225ede4552dd',
  verifyCommandMenuItem: 'd05d82b1-4e2e-4268-88c1-29a4a3b57e9c',
  settingsFrontComponent: '24fd9712-75c8-4686-ad88-567d89e8d87b',
  settingsMenuItem: 'bba39cf1-1ffb-465c-a461-067549b0f67e',
} as const;

export const VIEW_IDS = {
  needsAttentionView: '27051dcc-abbc-42f2-9e30-f7dc55d0f464',
  viewFieldName: '33353430-022f-481b-a0b4-f8f5a0ae8993',
  viewFieldEmails: '70843f93-b5c0-46ef-9c70-2e7b1165b018',
  viewFieldStatus: '3e540337-23c4-4cc2-921b-7eab02aed15d',
  viewFieldReason: 'f14f1eab-da5b-4e31-b3b2-0d8f707fd3d8',
  viewFieldLastCheckedAt: '9b3d0edc-315b-40e7-ab7e-839de2bae808',
  viewFilterStatus: '5237b86d-6403-4aba-b773-c4471d4a5a74',
  viewSortLastCheckedAt: '28c358b7-40fd-4950-9f6f-aa9afc94bfb1',
} as const;
