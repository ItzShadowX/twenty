import { isNonEmptyString, isString } from '@sniptt/guards';
import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { type BackgroundJobPayload } from 'src/jobs/background-jobs';
import { WEBHOOK_TOKEN_HEADER } from 'src/jobs/firecrawl-job-registry';

type FirecrawlWebhookBody = {
  id?: unknown;
  jobId?: unknown;
  type?: unknown;
  metadata?: { twentyWorkspaceId?: unknown } | null;
};

const ignored = (status: number, reason: string) => ({
  __twentyHttpResponse: true as const,
  status,
  body: { ignored: true, reason },
});

const readHeader = (
  headers: Record<string, string | undefined>,
  name: string,
): string | undefined =>
  Object.entries(headers).find(([key]) => key.toLowerCase() === name)?.[1];

const handler = (event: RoutePayload<FirecrawlWebhookBody>) => {
  const body = event.body ?? {};
  const workspaceId = body.metadata?.twentyWorkspaceId;
  const jobId = isString(body.id)
    ? body.id
    : isString(body.jobId)
      ? body.jobId
      : undefined;
  const token = readHeader(event.headers, WEBHOOK_TOKEN_HEADER);

  if (!isString(workspaceId) || !isNonEmptyString(workspaceId)) {
    return ignored(400, 'Missing workspace metadata.');
  }

  if (!isNonEmptyString(jobId)) {
    return ignored(400, 'Missing job id.');
  }

  if (!isNonEmptyString(token)) {
    return ignored(401, 'Missing token.');
  }

  const payload: BackgroundJobPayload = {
    action: 'webhook',
    jobId,
    eventType: isString(body.type) ? body.type : undefined,
    token,
  };

  return {
    workspaceId,
    targetLogicFunctionUniversalIdentifier:
      LOGIC_FUNCTION_IDS.processFirecrawlJob,
    payload,
  };
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.firecrawlWebhook,
  name: 'firecrawl_webhook',
  description:
    'Receives Firecrawl crawl and batch scrape webhooks and hands them to the job processor.',
  timeoutSeconds: 30,
  serverRouteTriggerSettings: {
    forwardedRequestHeaders: [WEBHOOK_TOKEN_HEADER],
    httpMethods: ['POST'],
  },
  handler,
});
