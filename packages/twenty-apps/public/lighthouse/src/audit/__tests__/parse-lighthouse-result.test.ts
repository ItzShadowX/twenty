import { describe, expect, it } from 'vitest';

import {
  LighthouseRunError,
  parseLighthouseResponse,
} from 'src/audit/parse-lighthouse-result';
import { type LighthouseResult } from 'src/types/lighthouse.types';

import fixture from './fixtures/lighthouse-result.fixture.json';

const lighthouseResult = fixture as unknown as LighthouseResult;

describe('parseLighthouseResponse', () => {
  it('reads scores, lab metrics and the final URL from a Lighthouse result', () => {
    const summary = parseLighthouseResponse({
      response: lighthouseResult,
      requestedUrl: 'https://example-saas.com',
      strategy: 'MOBILE',
    });

    expect(summary.scores).toEqual({
      performance: 76,
      accessibility: 88,
      bestPractices: 100,
      seo: 100,
    });
    expect(summary.metrics.lcpMs).toBeCloseTo(2160, 0);
    expect(summary.metrics.tbtMs).toBeCloseTo(692.5, 1);
    expect(summary.metrics.cls).toBeCloseTo(0.012, 3);
    expect(summary.finalUrl).toBe('https://example-saas.com/');
    expect(summary.lighthouseVersion).toBe('13.6.0');
    expect(summary.findings.fieldData.category).toBe('NO_DATA');
  });

  it('ranks speed fixes by estimated savings and skips the metric audits', () => {
    const { findings } = parseLighthouseResponse({
      response: lighthouseResult,
      requestedUrl: 'https://example-saas.com',
      strategy: 'MOBILE',
    });
    const ids = findings.opportunities.map((opportunity) => opportunity.id);

    expect(ids[0]).toBe('bootup-time');
    expect(ids).toContain('unused-javascript');
    expect(ids).toContain('render-blocking-insight');
    expect(ids).not.toContain('largest-contentful-paint');
    expect(ids).not.toContain('total-blocking-time');
    expect(findings.opportunities.length).toBeLessThanOrEqual(8);
  });

  it('lists failing accessibility checks without markdown in their titles', () => {
    const { findings } = parseLighthouseResponse({
      response: lighthouseResult,
      requestedUrl: 'https://example-saas.com',
      strategy: 'MOBILE',
    });
    const titles = findings.failedChecks.accessibility.map(
      (check) => check.title,
    );

    expect(titles).toContain(
      'Background and foreground colors do not have a sufficient contrast ratio.',
    );
    expect(titles.some((title) => title.includes('`'))).toBe(false);
    expect(findings.failedChecks.seo).toEqual([]);
  });

  it('reads Chrome UX Report field data from a PageSpeed response', () => {
    const summary = parseLighthouseResponse({
      response: {
        lighthouseResult,
        loadingExperience: {
          overall_category: 'SLOW',
          metrics: {
            LARGEST_CONTENTFUL_PAINT_MS: { percentile: 4100, category: 'SLOW' },
            INTERACTION_TO_NEXT_PAINT: { percentile: 350, category: 'AVERAGE' },
            CUMULATIVE_LAYOUT_SHIFT_SCORE: {
              percentile: 12,
              category: 'AVERAGE',
            },
          },
        },
      },
      requestedUrl: 'https://example-saas.com',
      strategy: 'MOBILE',
    });

    expect(summary.findings.fieldData).toEqual({
      category: 'SLOW',
      lcpMs: 4100,
      inpMs: 350,
      cls: 0.12,
    });
  });

  it('turns a Lighthouse runtime error into a readable failure', () => {
    expect(() =>
      parseLighthouseResponse({
        response: {
          ...lighthouseResult,
          runtimeError: {
            code: 'FAILED_DOCUMENT_REQUEST',
            message: 'net::ERR',
          },
        },
        requestedUrl: 'https://broken.example',
        strategy: 'MOBILE',
      }),
    ).toThrow(/could not be loaded/);
  });

  it('rejects a response without categories', () => {
    expect(() =>
      parseLighthouseResponse({
        response: { lighthouseResult: {} },
        requestedUrl: 'https://example.com',
        strategy: 'MOBILE',
      }),
    ).toThrow(LighthouseRunError);
  });
});
