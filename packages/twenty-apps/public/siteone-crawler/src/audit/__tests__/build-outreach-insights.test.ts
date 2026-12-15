import { describe, expect, it } from 'vitest';

import {
  buildOutreachInsights,
  formatInsights,
} from 'src/audit/build-outreach-insights';
import { type ParsedSiteReport } from 'src/audit/parse-siteone-report';

const NOW = new Date('2026-12-15T12:00:00Z');

const buildReport = (
  overrides: Partial<ParsedSiteReport> = {},
): ParsedSiteReport => ({
  url: 'https://acme.com/',
  crawlerVersion: '2.5.1',
  qualityScore: 9.4,
  qualityLabel: 'Excellent',
  scores: {
    performance: 9.5,
    seo: 9.6,
    security: 9.2,
    accessibility: 9.3,
    bestPractices: 9.4,
  },
  stats: {
    urlsCrawled: 40,
    pagesCrawled: 12,
    brokenLinks: 0,
    redirects: 0,
    serverErrors: 0,
    averageResponseMs: 200,
    criticalIssues: 0,
    warnings: 0,
  },
  findings: {
    categories: [],
    fixes: [],
    issues: [],
    brokenLinks: [],
    redirects: [],
    seoPages: [],
    slowPages: [],
    security: [],
    certificate: null,
  },
  seoCounts: {
    missingTitle: 0,
    longTitle: 0,
    missingDescription: 0,
    missingH1: 0,
  },
  duplicateTitles: 0,
  duplicateDescriptions: 0,
  ...overrides,
});

describe('buildOutreachInsights', () => {
  it('says the site is healthy when nothing is wrong', () => {
    const insights = buildOutreachInsights(buildReport(), NOW);

    expect(insights).toHaveLength(1);
    expect(insights[0]).toContain('good technical shape');
  });

  it('leads with the score and concrete problems', () => {
    const report = buildReport({
      qualityScore: 6.2,
      qualityLabel: 'Fair',
      stats: { ...buildReport().stats, brokenLinks: 3, serverErrors: 1 },
      findings: {
        ...buildReport().findings,
        brokenLinks: [
          {
            url: 'https://acme.com/old-plans',
            foundOn: '/pricing',
            statusCode: 404,
          },
        ],
        certificate: { issuer: 'R3', validTo: '2026-12-25T00:00:00.000Z' },
        categories: [{ key: 'seo', name: 'SEO', score: 5.1, label: 'Fair' }],
        fixes: [
          {
            category: 'SEO',
            points: 1.2,
            reason: '8 pages have no meta description',
            fix: 'Add one per page.',
          },
        ],
      },
      seoCounts: {
        missingTitle: 0,
        longTitle: 2,
        missingDescription: 8,
        missingH1: 0,
      },
    });
    const insights = buildOutreachInsights(report, NOW);

    expect(insights[0]).toBe(
      'Overall website quality scores 6.2/10 (Fair) across 12 pages.',
    );
    expect(insights).toContain(
      '3 broken links (404) found, for example /old-plans linked from /pricing.',
    );
    expect(insights).toContain(
      '1 URL returned a server error (5xx) during the crawl.',
    );
    expect(insights).toContain('The SSL certificate expires in 9 days.');
    expect(insights).toContain(
      'On-page SEO gaps: 8 pages without a meta description, 2 titles too long for Google results.',
    );
    expect(insights.length).toBeLessThanOrEqual(6);
  });

  it('reports an expired certificate', () => {
    const report = buildReport({
      findings: {
        ...buildReport().findings,
        certificate: { issuer: null, validTo: '2026-11-01T00:00:00.000Z' },
      },
    });

    expect(buildOutreachInsights(report, NOW)[0]).toContain('has expired');
  });

  it('formats insights as a bullet list', () => {
    expect(formatInsights(['One.', 'Two.'])).toBe('- One.\n- Two.');
  });
});
