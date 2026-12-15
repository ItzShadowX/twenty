import { describe, expect, it } from 'vitest';

import {
  parseSiteOneReport,
  SiteOneReportError,
} from 'src/audit/parse-siteone-report';
import { type SiteOneReport } from 'src/types/siteone.types';

import fixture from './fixtures/siteone-report.fixture.json';

const REPORT = fixture as SiteOneReport;

describe('parseSiteOneReport', () => {
  const parsed = parseSiteOneReport(REPORT, 'https://crawler.siteone.io');

  it('reads the overall and category scores', () => {
    expect(parsed.url).toBe('https://crawler.siteone.io/');
    expect(parsed.qualityScore).toBe(8.7);
    expect(parsed.qualityLabel).toBe('Good');
    expect(Object.keys(parsed.scores)).toEqual([
      'performance',
      'seo',
      'security',
      'accessibility',
      'bestPractices',
    ]);
    expect(
      Object.values(parsed.scores).every((score) => typeof score === 'number'),
    ).toBe(true);
  });

  it('counts pages, URLs and response codes', () => {
    expect(parsed.stats).toMatchObject({
      urlsCrawled: 76,
      pagesCrawled: 56,
      brokenLinks: 0,
      serverErrors: 0,
      averageResponseMs: 870,
    });
  });

  it('ignores skipped external URLs in the issue list', () => {
    expect(
      parsed.findings.issues.some((issue) => issue.code === 'skipped'),
    ).toBe(false);
    expect(parsed.stats.criticalIssues).toBe(0);
    expect(parsed.stats.warnings).toBe(parsed.findings.issues.length);
  });

  it('strips the validity note from the certificate expiry date', () => {
    expect(parsed.findings.certificate?.validTo).toBe(
      '2027-03-13T15:43:29.000Z',
    );
  });

  it('keeps fixes sorted by points with their category name', () => {
    const points = parsed.findings.fixes.map((fix) => fix.points);

    expect(points).toEqual([...points].sort((first, second) => second - first));
    expect(parsed.findings.fixes.every((fix) => fix.category !== '')).toBe(
      true,
    );
  });

  it('flags broken links, server errors and SEO gaps', () => {
    const report: SiteOneReport = {
      url: 'https://acme.com/',
      stats: {
        totalUrls: 12,
        htmlPages: 3,
        countByStatus: { '200': 9, '404': 2, '503': 1 },
      },
      tables: {
        '404': {
          totalRows: 2,
          rows: [
            {
              url: 'https://acme.com/old',
              sourceUqId: '/pricing',
              statusCode: '404',
            },
            { url: 'https://acme.com/gone', statusCode: '404' },
          ],
        },
        seo: {
          rows: [
            {
              urlPathAndQuery: '/',
              title: 'Acme',
              description: 'Widgets',
              h1: 'Acme',
            },
            { urlPathAndQuery: '/about', title: '', description: '', h1: '' },
            { urlPathAndQuery: '/private', title: '', robotsIndex: '0' },
          ],
        },
      },
    };
    const result = parseSiteOneReport(report, 'https://acme.com/');

    expect(result.stats.brokenLinks).toBe(2);
    expect(result.stats.serverErrors).toBe(1);
    expect(result.findings.brokenLinks[0]).toEqual({
      url: 'https://acme.com/old',
      foundOn: '/pricing',
      statusCode: 404,
    });
    expect(result.seoCounts).toEqual({
      missingTitle: 1,
      longTitle: 0,
      missingDescription: 1,
      missingH1: 1,
    });
    expect(result.findings.seoPages).toEqual([
      {
        path: '/about',
        problems: ['No title', 'No meta description', 'No H1 heading'],
      },
    ]);
  });

  it('rejects a crawl the website blocked', () => {
    expect(() =>
      parseSiteOneReport(
        {
          stats: {
            totalUrls: 14,
            htmlPages: 1,
            countByStatus: { '200': 12, '301': 1, '403': 1 },
          },
        },
        'https://acme.com/',
      ),
    ).toThrow(
      'The website refused the crawler (HTTP 403), so it could not be audited.',
    );
  });

  it('does not count forbidden pages as broken links', () => {
    const result = parseSiteOneReport(
      {
        stats: {
          totalUrls: 30,
          htmlPages: 10,
          countByStatus: { '200': 27, '403': 2, '410': 1 },
        },
      },
      'https://acme.com/',
    );

    expect(result.stats.brokenLinks).toBe(1);
  });

  it('rejects reports without any crawled URL', () => {
    expect(() =>
      parseSiteOneReport({ stats: { totalUrls: 0 } }, 'https://acme.com/'),
    ).toThrow(SiteOneReportError);
    expect(() => parseSiteOneReport({}, 'https://acme.com/')).toThrow(
      SiteOneReportError,
    );
  });
});
