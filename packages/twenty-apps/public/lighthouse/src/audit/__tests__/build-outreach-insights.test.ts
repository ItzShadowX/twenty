import { describe, expect, it } from 'vitest';

import {
  buildOutreachInsights,
  formatInsights,
} from 'src/audit/build-outreach-insights';
import { type AuditSummary } from 'src/types/lighthouse.types';

const buildSummary = (overrides: Partial<AuditSummary> = {}): AuditSummary => ({
  requestedUrl: 'https://acme.com',
  finalUrl: 'https://acme.com/',
  strategy: 'MOBILE',
  lighthouseVersion: '13.6.0',
  auditedAt: '2026-12-15T00:00:00.000Z',
  scores: { performance: 95, accessibility: 96, bestPractices: 100, seo: 100 },
  metrics: {
    lcpMs: 1800,
    fcpMs: 900,
    tbtMs: 50,
    cls: 0.01,
    speedIndexMs: 2000,
  },
  findings: {
    opportunities: [],
    failedChecks: { accessibility: [], bestPractices: [], seo: [] },
    fieldData: { category: 'NO_DATA', lcpMs: null, inpMs: null, cls: null },
    runWarnings: [],
  },
  ...overrides,
});

describe('buildOutreachInsights', () => {
  it('explains slow loading in plain language with the top fixes', () => {
    const insights = buildOutreachInsights(
      buildSummary({
        scores: {
          performance: 34,
          accessibility: 96,
          bestPractices: 100,
          seo: 100,
        },
        metrics: {
          lcpMs: 5800,
          fcpMs: 2100,
          tbtMs: 900,
          cls: 0.3,
          speedIndexMs: 6000,
        },
        findings: {
          opportunities: [
            {
              id: 'unused-javascript',
              title: 'Reduce unused JavaScript',
              displayValue: 'Est savings of 194 KiB',
              savingsMs: 1200,
              savingsBytes: 199_000,
            },
            {
              id: 'render-blocking-insight',
              title: 'Render-blocking requests',
              savingsMs: 200,
              savingsBytes: 0,
            },
          ],
          failedChecks: { accessibility: [], bestPractices: [], seo: [] },
          fieldData: { category: 'SLOW', lcpMs: 4100, inpMs: 350, cls: 0.12 },
          runWarnings: [],
        },
      }),
    );

    expect(insights[0]).toBe(
      'Mobile performance scores 34/100 (poor; Google treats 90+ as good).',
    );
    expect(insights).toContain(
      'The main content takes 5.8 s to appear on mobile (good is under 2.5 s), long enough for visitors to give up.',
    );
    expect(
      insights.some((insight) =>
        insight.includes('Scripts block the page for 900 ms'),
      ),
    ).toBe(true);
    expect(
      insights.some((insight) => insight.includes('layout shift 0.30')),
    ).toBe(true);
    expect(
      insights.some((insight) =>
        insight.includes('Real Chrome visitors rate the page speed as slow'),
      ),
    ).toBe(true);
    expect(
      insights.some((insight) => insight.includes('Real visitors wait 350 ms')),
    ).toBe(true);
    expect(insights).toContain(
      'Biggest speed fixes: Reduce unused JavaScript (Est savings of 194 KiB); Render-blocking requests.',
    );
  });

  it('lists failing SEO and accessibility checks when those scores are low', () => {
    const insights = buildOutreachInsights(
      buildSummary({
        scores: {
          performance: 95,
          accessibility: 70,
          bestPractices: 100,
          seo: 75,
        },
        findings: {
          opportunities: [],
          failedChecks: {
            seo: [
              {
                id: 'meta-description',
                title: 'Document does not have a meta description',
              },
              { id: 'image-alt', title: 'Links are not crawlable.' },
            ],
            accessibility: [
              {
                id: 'color-contrast',
                title:
                  'Background and foreground colors do not have a sufficient contrast ratio.',
              },
            ],
            bestPractices: [],
          },
          fieldData: { category: 'FAST', lcpMs: null, inpMs: null, cls: null },
          runWarnings: [],
        },
      }),
    );

    expect(insights).toEqual([
      'SEO scores 75/100. Failing checks: Document does not have a meta description; Links are not crawlable.',
      'Accessibility scores 70/100. Issues include: Background and foreground colors do not have a sufficient contrast ratio.',
    ]);
  });

  it('suggests another angle when the site is already in good shape', () => {
    expect(buildOutreachInsights(buildSummary())).toEqual([
      'The site is in good shape on mobile (performance 95, accessibility 96, best practices 100, SEO 100). Lead with something other than speed or SEO.',
    ]);
  });

  it('formats insights as a bullet list', () => {
    expect(formatInsights(['One.', 'Two.'])).toBe('- One.\n- Two.');
  });
});
