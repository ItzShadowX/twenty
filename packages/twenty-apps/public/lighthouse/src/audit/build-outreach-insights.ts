import { isNonEmptyArray } from '@sniptt/guards';

import {
  type AuditSummary,
  type FailedCheck,
} from 'src/types/lighthouse.types';

const MAX_LISTED_FIXES = 3;
const MAX_LISTED_CHECKS = 3;

// Google's published "good" thresholds for Core Web Vitals and the lab metrics Lighthouse weights most.
const THRESHOLDS = {
  lcpGoodMs: 2_500,
  lcpPoorMs: 4_000,
  cls: 0.1,
  tbtGoodMs: 200,
  inpGoodMs: 200,
  goodScore: 90,
  poorScore: 50,
};

const formatSeconds = (milliseconds: number) =>
  `${(milliseconds / 1000).toFixed(1)} s`;

const describeDevice = (summary: AuditSummary) =>
  summary.strategy === 'DESKTOP' ? 'desktop' : 'mobile';

const describeScoreBand = (score: number) =>
  score >= THRESHOLDS.goodScore
    ? 'good'
    : score >= THRESHOLDS.poorScore
      ? 'needs improvement'
      : 'poor';

const listTitles = (checks: FailedCheck[]) =>
  checks
    .slice(0, MAX_LISTED_CHECKS)
    .map((check) => check.title.replace(/\.$/, ''))
    .join('; ');

const buildSpeedInsights = (summary: AuditSummary): string[] => {
  const { scores, metrics, findings } = summary;
  const device = describeDevice(summary);
  const insights: string[] = [];

  if (
    scores.performance !== null &&
    scores.performance < THRESHOLDS.goodScore
  ) {
    insights.push(
      `${device === 'mobile' ? 'Mobile' : 'Desktop'} performance scores ${scores.performance}/100 (${describeScoreBand(scores.performance)}; Google treats 90+ as good).`,
    );
  }

  if (
    findings.fieldData.category === 'SLOW' ||
    findings.fieldData.category === 'AVERAGE'
  ) {
    insights.push(
      `Real Chrome visitors rate the page speed as ${findings.fieldData.category === 'SLOW' ? 'slow' : 'needing improvement'} (Core Web Vitals field data).`,
    );
  }

  if (metrics.lcpMs !== null && metrics.lcpMs > THRESHOLDS.lcpGoodMs) {
    insights.push(
      `The main content takes ${formatSeconds(metrics.lcpMs)} to appear on ${device} (good is under 2.5 s)${metrics.lcpMs > THRESHOLDS.lcpPoorMs ? ', long enough for visitors to give up' : ''}.`,
    );
  }

  if (metrics.tbtMs !== null && metrics.tbtMs > THRESHOLDS.tbtGoodMs) {
    insights.push(
      `Scripts block the page for ${Math.round(metrics.tbtMs)} ms while loading (good is under 200 ms), so taps and clicks feel slow.`,
    );
  }

  if (metrics.cls !== null && metrics.cls > THRESHOLDS.cls) {
    insights.push(
      `Content jumps around while loading (layout shift ${metrics.cls.toFixed(2)}, good is under 0.1).`,
    );
  }

  if (
    findings.fieldData.inpMs !== null &&
    findings.fieldData.inpMs > THRESHOLDS.inpGoodMs
  ) {
    insights.push(
      `Real visitors wait ${findings.fieldData.inpMs} ms for the page to react to a click (good is under 200 ms).`,
    );
  }

  const fixes = findings.opportunities.slice(0, MAX_LISTED_FIXES);

  if (
    isNonEmptyArray(fixes) &&
    scores.performance !== null &&
    scores.performance < THRESHOLDS.goodScore
  ) {
    insights.push(
      `Biggest speed fixes: ${fixes
        .map((fix) =>
          fix.displayValue ? `${fix.title} (${fix.displayValue})` : fix.title,
        )
        .join('; ')}.`,
    );
  }

  return insights;
};

const buildQualityInsights = (summary: AuditSummary): string[] => {
  const { scores, findings } = summary;
  const insights: string[] = [];

  if (
    scores.seo !== null &&
    scores.seo < THRESHOLDS.goodScore &&
    isNonEmptyArray(findings.failedChecks.seo)
  ) {
    insights.push(
      `SEO scores ${scores.seo}/100. Failing checks: ${listTitles(findings.failedChecks.seo)}.`,
    );
  }

  if (
    scores.accessibility !== null &&
    scores.accessibility < THRESHOLDS.goodScore &&
    isNonEmptyArray(findings.failedChecks.accessibility)
  ) {
    insights.push(
      `Accessibility scores ${scores.accessibility}/100. Issues include: ${listTitles(findings.failedChecks.accessibility)}.`,
    );
  }

  if (
    scores.bestPractices !== null &&
    scores.bestPractices < THRESHOLDS.goodScore &&
    isNonEmptyArray(findings.failedChecks.bestPractices)
  ) {
    insights.push(
      `Best practices score ${scores.bestPractices}/100: ${listTitles(findings.failedChecks.bestPractices)}.`,
    );
  }

  return insights;
};

export const buildOutreachInsights = (summary: AuditSummary): string[] => {
  const insights = [
    ...buildSpeedInsights(summary),
    ...buildQualityInsights(summary),
  ];

  if (insights.length > 0) {
    return insights;
  }

  const scoreList = (
    [
      ['performance', summary.scores.performance],
      ['accessibility', summary.scores.accessibility],
      ['best practices', summary.scores.bestPractices],
      ['SEO', summary.scores.seo],
    ] as const
  )
    .filter(([, score]) => score !== null)
    .map(([label, score]) => `${label} ${score}`)
    .join(', ');

  return [
    `The site is in good shape on ${describeDevice(summary)} (${scoreList}). Lead with something other than speed or SEO.`,
  ];
};

export const formatInsights = (insights: string[]): string =>
  insights.map((insight) => `- ${insight}`).join('\n');
