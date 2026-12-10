import { describe, expect, it } from 'vitest';

import {
  buildCompanyPatch,
  buildProfileFacts,
  mergeProfilesByPage,
} from 'src/enrichment/company-profile-mapping';

describe('mergeProfilesByPage', () => {
  it('prefers the page that owns each topic and treats unknown pricing as a last resort', () => {
    expect(
      mergeProfilesByPage({
        HOMEPAGE: {
          industry: 'Logistics',
          pricingModel: 'UNKNOWN',
          headquartersCity: 'Paris',
        },
        PRICING: { pricingModel: 'SUBSCRIPTION', startingPrice: '$49/month' },
        CONTACT: { headquartersCity: 'Berlin' },
      }),
    ).toEqual({
      industry: 'Logistics',
      pricingModel: 'SUBSCRIPTION',
      startingPrice: '$49/month',
      headquartersCity: 'Berlin',
    });
  });

  it('keeps unknown pricing when no page knows better', () => {
    expect(
      mergeProfilesByPage({ HOMEPAGE: { pricingModel: 'UNKNOWN' } }),
    ).toEqual({
      pricingModel: 'UNKNOWN',
    });
  });
});

describe('buildCompanyPatch', () => {
  const facts = buildProfileFacts({
    profile: {
      summary: 'Acme ships widgets.',
      industry: 'Manufacturing',
      foundedYear: 1890,
      employeeCount: 250,
      headquartersCity: 'Austin',
      headquartersCountry: 'United States',
      contactEmails: 'Sales@Acme.com, not-an-email',
      linkedinUrl: 'https://www.linkedin.com/company/acme',
    },
    regexEmails: ['support@acme.com'],
    technologies: ['Next.js'],
  });

  it('fills app fields and only empty standard fields', () => {
    const patch = buildCompanyPatch(
      {
        id: 'company-1',
        linkedinLink: {
          primaryLinkUrl: 'https://linkedin.com/company/existing',
        },
        employees: null,
      },
      facts,
    );

    expect(patch).toMatchObject({
      firecrawlSummary: 'Acme ships widgets.',
      firecrawlIndustry: 'Manufacturing',
      firecrawlFoundedYear: 1890,
      firecrawlEmployeeCount: 250,
      firecrawlHeadquarters: 'Austin, United States',
      firecrawlContactEmails: 'sales@acme.com, support@acme.com',
      firecrawlTechnologies: 'Next.js',
      employees: 250,
    });
    expect(patch).not.toHaveProperty('linkedinLink');
  });

  it('ignores implausible founding years', () => {
    expect(
      buildProfileFacts({
        profile: { foundedYear: 3020 },
        regexEmails: [],
        technologies: [],
      }).foundedYear,
    ).toBeUndefined();
  });
});
