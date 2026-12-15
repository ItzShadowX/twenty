import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeFailedReport, trimReport } from './report.mjs';

test('explains a crawl where no URL answered', () => {
  assert.match(
    describeFailedReport({
      stats: { totalUrls: 1, countByStatus: { '-1': 1 } },
    }),
    /could not be reached/,
  );
});

test('falls back to the crawler analysis error', () => {
  assert.equal(
    describeFailedReport({
      stats: { totalUrls: 2, countByStatus: { '-1': 1, 500: 1 } },
      summary: {
        items: [{ aplCode: 'analysis-manager-error', text: 'No working URL.' }],
      },
    }),
    'No working URL.',
  );
  assert.equal(describeFailedReport({}), null);
});

test('keeps the start URL and counts HTML pages', () => {
  const report = trimReport({
    crawler: { version: '2.5.1' },
    options: { url: 'https://acme.com/' },
    results: [{ type: 1 }, { type: 2 }, { type: 1 }],
    stats: { totalUrls: 3 },
    summary: { items: [] },
    tables: {},
  });

  assert.equal(report.url, 'https://acme.com/');
  assert.equal(report.stats.htmlPages, 2);
});

test('keeps every SEO row but caps other tables', () => {
  const seoRows = Array.from({ length: 120 }, (_, index) => ({
    urlPathAndQuery: `/page-${index}`,
    title: 'Page',
    description: '',
    h1: 'Heading',
    ogImage: 'https://acme.com/og.png',
  }));
  const redirectRows = Array.from({ length: 120 }, (_, index) => ({
    url: `/old-${index}`,
  }));
  const report = trimReport({
    tables: {
      seo: { rows: seoRows },
      redirects: { rows: redirectRows },
    },
  });

  assert.equal(report.tables.seo.rows.length, 120);
  assert.equal(report.tables.seo.rows[0].ogImage, undefined);
  assert.equal(report.tables.seo.rows[0].description, '');
  assert.equal(report.tables.redirects.rows.length, 50);
  assert.equal(report.tables.redirects.totalRows, 120);
});
