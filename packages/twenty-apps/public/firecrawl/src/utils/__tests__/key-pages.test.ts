import { describe, expect, it } from 'vitest';

import {
  classifyKeyPageUrl,
  findKeyPages,
  guessTrackedPageType,
  isEmailOnSite,
} from 'src/utils/key-pages';

describe('findKeyPages', () => {
  it('keeps the shallowest page of each type on the same site', () => {
    const pages = findKeyPages(
      [
        'https://acme.com/pricing/enterprise',
        'https://acme.com/pricing?utm_source=nav',
        'https://www.acme.com/about',
        'https://acme.com/blog/hello-world',
        'https://acme.com/blog',
        'https://other.com/pricing',
        'https://acme.com/logo.png',
        'mailto:hi@acme.com',
      ],
      'https://acme.com',
    );

    expect(pages).toEqual(
      expect.arrayContaining([
        { type: 'PRICING', url: 'https://acme.com/pricing' },
        { type: 'ABOUT', url: 'https://www.acme.com/about' },
        { type: 'BLOG', url: 'https://acme.com/blog' },
      ]),
    );
    expect(pages).toHaveLength(3);
  });

  it('treats applicant tracking systems and careers subdomains as careers pages', () => {
    expect(
      classifyKeyPageUrl('https://boards.greenhouse.io/acme', 'acme.com'),
    ).toBe('CAREERS');
    expect(classifyKeyPageUrl('https://jobs.acme.com/', 'acme.com')).toBe(
      'CAREERS',
    );
  });

  it('classifies by path, not by a hostname that looks like a key page', () => {
    expect(classifyKeyPageUrl('https://people.ai/', 'people.ai')).toBeNull();
    expect(classifyKeyPageUrl('https://people.ai/pricing', 'people.ai')).toBe(
      'PRICING',
    );
  });

  it('guesses a tracked page type from a URL', () => {
    expect(
      guessTrackedPageType('https://acme.com/changelog', 'https://acme.com'),
    ).toBe('CHANGELOG');
    expect(guessTrackedPageType('https://acme.com/', 'https://acme.com')).toBe(
      'HOMEPAGE',
    );
    expect(
      guessTrackedPageType('https://acme.com/something', 'https://acme.com'),
    ).toBe('OTHER');
  });
});

describe('asset and email filtering', () => {
  it('ignores static assets even when their path looks like a key page', () => {
    expect(
      findKeyPages(
        [
          'https://acme.com/_next/static/media/font.woff2?dpl=1',
          'https://acme.com/assets/press/logo.svg',
          'https://acme.com/wp-content/uploads/careers.pdf',
        ],
        'https://acme.com',
      ),
    ).toEqual([]);
  });

  it('accepts emails on the company domain only', () => {
    expect(isEmailOnSite('sales@acme.com', 'https://www.acme.com')).toBe(true);
    expect(isEmailOnSite('jobs@careers.acme.com', 'https://acme.com')).toBe(
      true,
    );
    expect(isEmailOnSite('dario@anthropic.com', 'https://acme.com')).toBe(
      false,
    );
  });
});
