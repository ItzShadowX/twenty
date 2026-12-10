import { describe, expect, it } from 'vitest';

import {
  deriveCompanyName,
  toCompanyCandidates,
} from 'src/enrichment/find-companies';

describe('deriveCompanyName', () => {
  it('picks the title segment that matches the host', () => {
    expect(
      deriveCompanyName(
        'Route planning software | Acme Logistics',
        'acmelogistics.com',
      ),
    ).toBe('Acme Logistics');
  });

  it('falls back to the host label', () => {
    expect(deriveCompanyName(undefined, 'acme.io')).toBe('Acme');
  });
});

describe('toCompanyCandidates', () => {
  it('keeps one candidate per company site and skips directories and excluded hosts', () => {
    const candidates = toCompanyCandidates(
      [
        {
          url: 'https://www.acme.com/pricing',
          title: 'Acme - Pricing',
          description: 'Widgets',
        },
        { url: 'https://acme.com/about', title: 'About Acme' },
        {
          url: 'https://www.linkedin.com/company/acme',
          title: 'Acme on LinkedIn',
        },
        { url: 'https://globex.com', title: 'Globex' },
      ],
      ['globex.com'],
    );

    expect(candidates).toEqual([
      {
        name: 'Acme',
        domain: 'acme.com',
        url: 'https://acme.com',
        description: 'Widgets',
      },
    ]);
  });
});

describe('deriveCompanyName with a colon', () => {
  it('splits titles like "Name: tagline"', () => {
    expect(
      deriveCompanyName('Attio: The CRM for the AI era', 'attio.com'),
    ).toBe('Attio');
  });
});
