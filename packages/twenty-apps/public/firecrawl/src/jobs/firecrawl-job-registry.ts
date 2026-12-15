import { isNonEmptyString } from '@sniptt/guards';
import { kv } from 'twenty-sdk/logic-function';

import {
  FIRECRAWL_VARIABLE_NAMES,
  LOGIC_FUNCTION_IDS,
} from 'src/constants/universal-identifiers';
import {
  getFirecrawlConfig,
  isFirecrawlCloudUrl,
} from 'src/utils/firecrawl-client';
import { type FirecrawlWebhookConfig } from 'src/types/firecrawl.types';

export type FirecrawlJobKind = 'crawl' | 'page-check';

export type FirecrawlJobRecord = {
  jobId: string;
  kind: FirecrawlJobKind;
  apiType: 'crawl' | 'batch';
  createdAt: string;
  state: 'running' | 'processing' | 'done';
  webScrapeId?: string;
  companyId?: string;
  trackedPageIds?: string[];
  withCareersJson?: boolean;
};

export const WEBHOOK_TOKEN_HEADER = 'x-twenty-firecrawl-token';

const JOB_KEY_PREFIX = 'firecrawl-job:';
const WEBHOOK_SECRET_KEY = 'firecrawl-webhook-secret';
const SERVER_ROUTES_URL_ENV = 'TWENTY_SERVER_ROUTES_URL';
const INTERNAL_API_URL_ENV = 'TWENTY_INTERNAL_API_URL';

const jobKey = (jobId: string) => `${JOB_KEY_PREFIX}${jobId}`;

export const registerFirecrawlJob = async (
  record: Omit<FirecrawlJobRecord, 'createdAt' | 'state'>,
): Promise<void> => {
  await kv.set<FirecrawlJobRecord>(jobKey(record.jobId), {
    ...record,
    createdAt: new Date().toISOString(),
    state: 'running',
  });
};

export const getFirecrawlJob = async (
  jobId: string,
): Promise<FirecrawlJobRecord | null> =>
  kv.get<FirecrawlJobRecord>(jobKey(jobId));

// The webhook and the poller can both see a finished job; the first to claim it processes it.
export const claimFirecrawlJob = async (
  jobId: string,
): Promise<FirecrawlJobRecord | null> => {
  const record = await getFirecrawlJob(jobId);

  if (!record || record.state !== 'running') {
    return null;
  }

  const claimed: FirecrawlJobRecord = { ...record, state: 'processing' };

  await kv.set(jobKey(jobId), claimed);

  return claimed;
};

export const releaseFirecrawlJob = async (
  record: FirecrawlJobRecord,
): Promise<void> => {
  await kv.set(jobKey(record.jobId), { ...record, state: 'running' });
};

export const completeFirecrawlJob = async (jobId: string): Promise<void> => {
  await kv.delete(jobKey(jobId));
};

export const getWebhookSecret = async (): Promise<string> => {
  const existing = await kv.get<string>(WEBHOOK_SECRET_KEY);

  if (isNonEmptyString(existing)) {
    return existing;
  }

  const secret = `${crypto.randomUUID()}${crypto.randomUUID()}`.replace(
    /-/g,
    '',
  );

  await kv.set(WEBHOOK_SECRET_KEY, secret);

  return secret;
};

const replaceOrigin = (url: string, origin: string): string | null => {
  try {
    const parsed = new URL(url);
    const target = new URL(origin);

    return `${target.origin}${parsed.pathname}`;
  } catch {
    return null;
  }
};

export const resolveWebhookUrl = (): string | null => {
  const serverRoutesUrl = process.env[SERVER_ROUTES_URL_ENV]?.trim();

  // Apps installed without a registration (local development) have no server routes.
  if (!isNonEmptyString(serverRoutesUrl)) {
    return null;
  }

  const routeUrl = `${serverRoutesUrl.replace(/\/+$/, '')}/${LOGIC_FUNCTION_IDS.firecrawlWebhook}`;
  const webhookBaseUrl =
    process.env[FIRECRAWL_VARIABLE_NAMES.webhookBaseUrl]?.trim();

  if (isNonEmptyString(webhookBaseUrl)) {
    return replaceOrigin(routeUrl, webhookBaseUrl);
  }
  const isCloud = isFirecrawlCloudUrl(getFirecrawlConfig().baseUrl);
  const internalApiUrl = process.env[INTERNAL_API_URL_ENV]?.trim();

  // A self-hosted Firecrawl usually shares a network with Twenty and cannot pass the public ingress.
  if (!isCloud && isNonEmptyString(internalApiUrl)) {
    return replaceOrigin(routeUrl, internalApiUrl);
  }

  if (isCloud && !routeUrl.startsWith('https://')) {
    return null;
  }

  return routeUrl;
};

export const buildFirecrawlWebhook = async (
  workspaceId: string | undefined,
): Promise<FirecrawlWebhookConfig | undefined> => {
  const url = resolveWebhookUrl();

  if (!url || !isNonEmptyString(workspaceId)) {
    return undefined;
  }

  try {
    return {
      url,
      headers: { [WEBHOOK_TOKEN_HEADER]: await getWebhookSecret() },
      metadata: { twentyWorkspaceId: workspaceId },
      events: ['completed', 'failed'],
    };
  } catch {
    return undefined;
  }
};
