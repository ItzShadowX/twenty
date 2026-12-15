import { describe, expect, it } from 'vitest';

import {
  buildCompanyPatch,
  buildCompletedAuditPatch,
  getSiteLabel,
} from 'src/audit/build-audit-records';
import { buildOutreachInsights } from 'src/audit/build-outreach-insights';
import { parseSiteOneReport } from 'src/audit/parse-siteone-report';
import { type SiteOneReport } from 'src/types/siteone.types';

import fixture from './fixtures/siteone-report.fixture.json';

const report = parseSiteOneReport(
  fixture as SiteOneReport,
  'https://crawler.siteone.io/',
);
const insights = buildOutreachInsights(
  report,
  new Date('2026-12-15T12:00:00Z'),
);
const completedAt = '2026-12-15T12:00:00.000Z';

describe('build audit records', () => {
  it('labels a site by its host without www', () => {
    expect(getSiteLabel('https://www.acme.com/pricing')).toBe('acme.com');
  });

  it('completes an audit record with scores, counts and findings', () => {
    expect(
      buildCompletedAuditPatch({ report, insights, completedAt }),
    ).toMatchObject({
      status: 'COMPLETED',
      qualityScore: 8.7,
      pagesCrawled: 56,
      urlsCrawled: 76,
      brokenLinks: 0,
      averageResponseMs: 870,
      crawlerVersion: report.crawlerVersion,
      errorMessage: null,
      completedAt,
      findings: report.findings,
    });
  });

  it('writes prefixed fields on the company', () => {
    const patch = buildCompanyPatch({ report, insights, completedAt });

    expect(patch).toMatchObject({
      siteoneQualityScore: 8.7,
      siteonePagesCrawled: 56,
      siteoneStatus: 'COMPLETED',
      siteoneError: null,
      siteoneCrawledAt: completedAt,
    });
    expect(String(patch.siteoneInsights).startsWith('- ')).toBe(true);
  });
});
