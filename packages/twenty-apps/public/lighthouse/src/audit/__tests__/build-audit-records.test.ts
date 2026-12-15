import { describe, expect, it } from 'vitest';

import {
  buildAuditRecord,
  buildCompanyPatch,
} from 'src/audit/build-audit-records';
import { parseLighthouseResponse } from 'src/audit/parse-lighthouse-result';
import { type LighthouseResult } from 'src/types/lighthouse.types';

import fixture from './fixtures/lighthouse-result.fixture.json';

const summary = parseLighthouseResponse({
  response: fixture as unknown as LighthouseResult,
  requestedUrl: 'https://example-saas.com',
  strategy: 'MOBILE',
});

describe('audit records', () => {
  it('rounds metrics into the units the CRM fields use', () => {
    const record = buildAuditRecord({
      summary,
      insights: ['One.'],
      companyId: 'company-1',
    });

    expect(record).toMatchObject({
      name: 'example-saas.com · Mobile',
      url: 'https://example-saas.com/',
      strategy: 'MOBILE',
      performanceScore: 76,
      lcpSeconds: 2.2,
      cls: 0.012,
      tbtMs: 693,
      fcpSeconds: 2.2,
      speedIndexSeconds: 5.1,
      fieldDataCategory: 'NO_DATA',
      insights: '- One.',
      companyId: 'company-1',
    });
  });

  it('marks the company completed and clears the previous error', () => {
    expect(buildCompanyPatch({ summary, insights: [] })).toMatchObject({
      lighthousePerformanceScore: 76,
      lighthouseSeoScore: 100,
      lighthouseLcpSeconds: 2.2,
      lighthouseStatus: 'COMPLETED',
      lighthouseError: null,
      lighthouseAuditedAt: '2026-12-15T18:24:49.314Z',
    });
  });
});
