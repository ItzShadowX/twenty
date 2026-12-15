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
