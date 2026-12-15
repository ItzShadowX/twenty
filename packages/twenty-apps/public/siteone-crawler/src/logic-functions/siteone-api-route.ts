import { defineLogicFunction, type RoutePayload } from 'twenty-sdk/define';
import { Response } from 'twenty-sdk/logic-function';

import { toErrorMessage } from 'src/audit/audit-company';
import {
  LOGIC_FUNCTION_IDS,
  ROUTE_PATHS,
} from 'src/constants/universal-identifiers';
import { queueAuditPage, queueCompanyAudits } from 'src/jobs/audit-jobs';
import {
  countCompanies,
  readCompanySelection,
} from 'src/utils/company-selection';
import { createSiteOneClient } from 'src/utils/siteone-client';
import { getSiteOneConfig } from 'src/utils/siteone-config';

const MAX_COMPANIES_QUEUED_DIRECTLY = 200;

type ExecuteRequest = {
  action?: string;
  params?: Record<string, unknown>;
};

const jsonResponse = (payload: unknown, status = 200): Response =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const checkHealth = async () => {
  const config = getSiteOneConfig();
  const startedAt = Date.now();
  const base = {
    apiUrl: config.apiUrl,
    hasApiToken: config.apiToken !== undefined,
  };

  try {
    const health = await createSiteOneClient(config).checkHealth();

    return {
      success: true,
      ...base,
      latencyMs: Date.now() - startedAt,
      ...health,
    };
  } catch (error) {
    return {
      success: false,
      ...base,
      latencyMs: Date.now() - startedAt,
      error: toErrorMessage(error),
    };
  }
};

const describeCompanies = (count: number) =>
  `${count} compan${count === 1 ? 'y' : 'ies'}`;

const queueAudits = async (params: Record<string, unknown>) => {
  const selection = readCompanySelection(params);

  if (!selection) {
    return jsonResponse(
      { success: false, message: 'Select at least one company.' },
      400,
    );
  }

  let queued: number;

  if (
    'companyIds' in selection &&
    selection.companyIds.length <= MAX_COMPANIES_QUEUED_DIRECTLY
  ) {
    queued = await queueCompanyAudits(selection.companyIds);
  } else {
    // Large selections are paged by a background job so the request stays within the route timeout.
    const filter =
      'companyIds' in selection
        ? { id: { in: selection.companyIds } }
        : selection.filter;

    queued =
      'companyIds' in selection
        ? selection.companyIds.length
        : await countCompanies(filter);

    if (queued > 0) {
      await queueAuditPage(filter);
    }
  }

  if (queued === 0) {
    return jsonResponse(
      { success: false, message: 'No companies match this selection.' },
      400,
    );
  }

  return jsonResponse({
    success: true,
    queued,
    message: `Queued SiteOne crawls for ${describeCompanies(queued)}. Results appear on each company as they finish.`,
  });
};

const handler = async (event: RoutePayload): Promise<Response> => {
  const body = (event.body ?? {}) as ExecuteRequest;
  const params = body.params ?? {};

  try {
    switch (body.action) {
      case 'health': {
        const result = await checkHealth();

        return jsonResponse(result, result.success ? 200 : 503);
      }
      case 'count-companies': {
        const selection = readCompanySelection(params);
        const count = !selection
          ? 0
          : 'companyIds' in selection
            ? selection.companyIds.length
            : await countCompanies(selection.filter);

        return jsonResponse({ success: true, count });
      }
      case 'queue-audits':
        return await queueAudits(params);
      default:
        return jsonResponse(
          {
            success: false,
            message: `Unknown action: ${body.action ?? 'none'}`,
          },
          400,
        );
    }
  } catch (error) {
    return jsonResponse(
      { success: false, message: toErrorMessage(error) },
      500,
    );
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.apiRoute,
  name: 'siteone_api_route',
  description:
    'Authenticated endpoint for the SiteOne front components: connection check and queueing crawls.',
  timeoutSeconds: 120,
  handler,
  httpRouteTriggerSettings: {
    path: ROUTE_PATHS.execute,
    httpMethod: 'POST',
    isAuthRequired: true,
  },
});
