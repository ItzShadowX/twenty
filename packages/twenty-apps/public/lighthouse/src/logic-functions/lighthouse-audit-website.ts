import { isNonEmptyString } from '@sniptt/guards';
import { defineLogicFunction, type InputJsonSchema } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import {
  auditCompany,
  auditUrl,
  toErrorMessage,
} from 'src/audit/audit-company';
import { type AuditStrategy } from 'src/constants/select-options';
import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import { type AuditSummary } from 'src/types/lighthouse.types';
import { getLighthouseConfig } from 'src/utils/lighthouse-config';
import { toWebsiteUrl } from 'src/utils/website-url';

type AuditWebsiteInput = {
  url?: string;
  companyId?: string;
  strategy?: string;
};

const inputSchema = {
  type: 'object',
  properties: {
    companyId: {
      type: 'string',
      description:
        'Twenty Company record ID. The company website is audited and the result is saved on the company.',
    },
    url: {
      type: 'string',
      description:
        'Website URL or domain to audit without saving, for example acme.com. Ignored when companyId is set.',
    },
    strategy: {
      type: 'string',
      enum: ['mobile', 'desktop'],
      description:
        'Device to emulate. Defaults to the strategy set in the app settings.',
    },
  },
} as const satisfies InputJsonSchema;

const readStrategy = (value: string | undefined): AuditStrategy | undefined =>
  value?.toLowerCase() === 'desktop'
    ? 'DESKTOP'
    : value?.toLowerCase() === 'mobile'
      ? 'MOBILE'
      : undefined;

const toToolResult = (summary: AuditSummary, insights: string[]) => ({
  url: summary.finalUrl,
  strategy: summary.strategy.toLowerCase(),
  scores: summary.scores,
  metrics: summary.metrics,
  fieldData: summary.findings.fieldData,
  topFixes: summary.findings.opportunities.slice(0, 5),
  failedChecks: summary.findings.failedChecks,
  insights,
});

const handler = async (input: AuditWebsiteInput) => {
  const strategy = readStrategy(input.strategy);

  if (isNonEmptyString(input.companyId)) {
    const result = await auditCompany({ companyId: input.companyId, strategy });

    return result.success
      ? {
          success: true,
          message: result.message,
          companyId: input.companyId,
          ...toToolResult(result.summary, result.insights),
        }
      : { success: false, message: result.message };
  }

  const url = toWebsiteUrl(input.url);

  if (!url) {
    return {
      success: false,
      message: 'Provide a companyId or a public website URL.',
    };
  }

  try {
    const config = getLighthouseConfig();
    const { summary, insights } = await auditUrl({
      url,
      strategy: strategy ?? config.strategy,
      config,
    });

    return {
      success: true,
      message: `Audited ${summary.finalUrl}.`,
      ...toToolResult(summary, insights),
    };
  } catch (error) {
    return { success: false, message: toErrorMessage(error) };
  }
};

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.auditWebsiteTool,
  name: 'lighthouse_audit_website',
  description:
    'Run a Google Lighthouse audit on a website: performance, accessibility, best practices and SEO scores (0-100), Core Web Vitals, the biggest speed fixes, failing checks and outreach talking points. Pass companyId to save the result on a Company. Takes 20 to 60 seconds.',
  timeoutSeconds: 300,
  toolTriggerSettings: {
    inputSchema,
  },
  workflowActionTriggerSettings: {
    label: 'Lighthouse: Audit Website',
    icon: 'IconGauge',
    inputSchema: jsonSchemaToInputSchema(inputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          companyId: { type: 'string' },
          url: { type: 'string' },
          strategy: { type: 'string' },
          scores: {
            type: 'object',
            properties: {
              performance: { type: 'number' },
              accessibility: { type: 'number' },
              bestPractices: { type: 'number' },
              seo: { type: 'number' },
            },
          },
          insights: { type: 'array', items: { type: 'string' } },
        },
      },
    ],
  },
  handler,
});
