import { describe, expect, it } from 'vitest';

import {
  diffContent,
  hashContent,
  limitSnapshot,
  MAX_SNAPSHOT_LENGTH,
  normalizeForComparison,
} from 'src/monitoring/content-diff';
import { judgeChangeByRules } from 'src/monitoring/judge-change';

describe('normalizeForComparison', () => {
  it('drops images and link targets so rotating URLs do not count as changes', () => {
    const first = normalizeForComparison(
      '# Pricing\n![hero](https://cdn.acme.com/a.png?v=1)\n[Start trial](https://acme.com/signup?ref=1)\n**Pro** $49/month',
    );
    const second = normalizeForComparison(
      '# Pricing\n![hero](https://cdn.acme.com/b.png?v=2)\n[Start trial](https://acme.com/signup?ref=2)\n**Pro** $49/month',
    );

    expect(first).toBe(second);
    expect(first).toContain('Start trial');
  });
});

describe('diffContent', () => {
  it('reports added and removed lines and flags tiny edits as trivial', () => {
    const diff = diffContent(
      'Pro $49/month\nTeam $99/month',
      'Pro $59/month\nTeam $99/month',
    );

    expect(diff.added).toEqual(['Pro $59/month']);
    expect(diff.removed).toEqual(['Pro $49/month']);
    expect(diff.isTrivial).toBe(true);
  });

  it('treats larger edits as meaningful', () => {
    const diff = diffContent(
      'Starter plan for small teams',
      'Starter plan for small teams\nEnterprise plan with SSO, audit logs and a dedicated success manager',
    );

    expect(diff.isTrivial).toBe(false);
  });
});

describe('hashContent', () => {
  it('is stable for the same content', async () => {
    expect(await hashContent('hello')).toBe(await hashContent('hello'));
    expect(await hashContent('hello')).not.toBe(await hashContent('hello!'));
  });
});

describe('judgeChangeByRules', () => {
  it('maps the page type to a signal type and importance', () => {
    const judgement = judgeChangeByRules({
      pageType: 'PRICING',
      companyName: 'Acme',
      diff: diffContent(
        'Pro plan costs $49 per month billed annually',
        'Pro plan costs $79 per month billed annually\nNew Enterprise plan with custom pricing',
      ),
    });

    expect(judgement).toMatchObject({
      meaningful: true,
      signalType: 'PRICING_CHANGE',
      title: 'Acme: pricing page changed',
      judgedBy: 'rules',
    });
  });
});

describe('limitSnapshot', () => {
  it('keeps short text and cuts long text at a line break', () => {
    expect(limitSnapshot('a\nb')).toBe('a\nb');

    const line = `${'x'.repeat(99)}\n`;
    const limited = limitSnapshot(line.repeat(MAX_SNAPSHOT_LENGTH / 50));

    expect(limited.length).toBeLessThanOrEqual(MAX_SNAPSHOT_LENGTH);
    expect(limited.endsWith('x')).toBe(true);
  });

  it('gives a stable hash for long pages that only changed past the limit', async () => {
    const base = 'line\n'.repeat(MAX_SNAPSHOT_LENGTH / 4);

    expect(await hashContent(limitSnapshot(`${base}old`))).toBe(
      await hashContent(limitSnapshot(`${base}new`)),
    );
  });
});
