import { describe, expect, it } from 'vitest';

import {
  normalizeBaseUrl,
  normalizeTargetUrl,
} from 'src/utils/firecrawl-client';
import {
  combineCrawledDocumentsMarkdown,
  extractSocialLinksAndEmails,
  extractSummaryFromMarkdown,
  normalizeMapLinks,
  normalizeSearchResults,
} from 'src/utils/format-helpers';

describe('firecrawl-client URL helpers', () => {
  it('normalizes base URL and strips trailing slashes', () => {
    expect(normalizeBaseUrl(undefined)).toBe('https://api.firecrawl.dev');
    expect(normalizeBaseUrl('  ')).toBe('https://api.firecrawl.dev');
    expect(normalizeBaseUrl('http://127.0.0.1:3002///')).toBe(
      'http://127.0.0.1:3002',
    );
  });

  it('adds https protocol when missing and rejects invalid protocols', () => {
    expect(normalizeTargetUrl('example.com')).toBe('https://example.com/');
    expect(normalizeTargetUrl('https://twenty.com/pricing')).toBe(
      'https://twenty.com/pricing',
    );
    expect(() => normalizeTargetUrl('')).toThrow(/URL is required/);
    expect(() => normalizeTargetUrl('ftp://example.com')).toThrow(
      /Unsupported protocol/,
    );
  });

  it.each([
    'http://localhost:3000',
    'http://server:3000/healthz',
    'reacher:8080',
    'http://db.internal',
    'http://127.0.0.1',
    'http://2130706433',
    'http://10.1.2.3',
    'http://172.18.0.5:5432',
    'http://192.168.1.1',
    'http://169.254.169.254/latest/meta-data',
    'http://[::1]',
    'http://[::ffff:127.0.0.1]',
    'http://[fd00::1]',
    'http://[fe80::1]',
  ])('refuses internal target %s', (url) => {
    expect(() => normalizeTargetUrl(url)).toThrow(/not allowed/);
  });

  it.each([
    'https://example.com',
    'http://8.8.8.8',
    'http://[2606:4700::1111]',
  ])('accepts public target %s', (url) => {
    expect(() => normalizeTargetUrl(url)).not.toThrow();
  });
});

describe('format-helpers', () => {
  it('extracts plain-text summary from markdown when no description is given', () => {
    const md =
      '# Acme Corp\n\nWe build **modern** [CRM tools](https://acme.com).';

    expect(extractSummaryFromMarkdown(md)).toBe(
      'Acme Corp We build modern CRM tools.',
    );
    expect(extractSummaryFromMarkdown(md, 'Custom meta description')).toBe(
      'Custom meta description',
    );
  });

  it('normalizes and deduplicates map links from string or object forms', () => {
    const links = normalizeMapLinks([
      'https://acme.com',
      { url: 'https://acme.com/pricing', title: 'Pricing' },
      'https://acme.com',
    ]);

    expect(links).toEqual([
      { url: 'https://acme.com', title: undefined, description: undefined },
      {
        url: 'https://acme.com/pricing',
        title: 'Pricing',
        description: undefined,
      },
    ]);
  });

  it('normalizes v2 search response with web and news arrays', () => {
    const items = normalizeSearchResults({
      success: true,
      data: {
        web: [{ url: 'https://twenty.com', title: 'Twenty' }],
        news: [{ url: 'https://news.example.com', title: 'Release' }],
      },
    });

    expect(items).toHaveLength(2);
    expect(items[0].url).toBe('https://twenty.com');
  });

  it('extracts LinkedIn, X, and non-image contact emails', () => {
    const extracted = extractSocialLinksAndEmails(
      ['https://www.linkedin.com/company/twentyhq', 'https://x.com/twentycrm'],
      'Contact us at hello@twenty.com or logo@2x.png',
    );

    expect(extracted.linkedinUrl).toBe(
      'https://www.linkedin.com/company/twentyhq',
    );
    expect(extracted.xUrl).toBe('https://x.com/twentycrm');
    expect(extracted.emails).toEqual(['hello@twenty.com']);
  });

  it('ignores domains that only end in x.com and X share links', () => {
    const extracted = extractSocialLinksAndEmails(
      [
        'https://www.dropbox.com/business',
        'https://netflix.com/browse',
        'https://x.com/intent/tweet?text=hi',
      ],
      '',
    );

    expect(extracted.xUrl).toBeUndefined();
  });

  it('combines multiple crawled documents into markdown sections', () => {
    const combined = combineCrawledDocumentsMarkdown([
      {
        markdown: 'Homepage body',
        metadata: { title: 'Home', sourceURL: 'https://acme.com' },
      },
      {
        markdown: 'Pricing body',
        metadata: { title: 'Pricing', sourceURL: 'https://acme.com/pricing' },
      },
    ]);

    expect(combined).toContain('## Home');
    expect(combined).toContain('Source: https://acme.com/pricing');
    expect(combined).toContain('Pricing body');
  });
});
