import { type ExtractionSchema } from 'src/extraction/extraction-schema';

export const BUSINESS_MODEL_VALUES = [
  'B2B',
  'B2C',
  'B2B_AND_B2C',
  'MARKETPLACE',
  'NON_PROFIT',
  'PUBLIC_SECTOR',
  'OTHER',
] as const;

export const PRICING_MODEL_VALUES = [
  'FREE',
  'FREEMIUM',
  'SUBSCRIPTION',
  'USAGE_BASED',
  'ONE_TIME',
  'CONTACT_SALES',
  'UNKNOWN',
] as const;

export const COMPANY_PROFILE_SCHEMA: ExtractionSchema = {
  prompt:
    'Extract facts about the company that owns this website for a CRM record. Use only what the page states or clearly implies. Leave a field empty (or 0 for numbers) when the page does not support it. Write plainly, without marketing language.',
  fields: {
    summary: {
      type: 'string',
      description:
        'Two or three plain sentences: what the company does, who it serves, and what sets it apart.',
    },
    industry: {
      type: 'string',
      description:
        'Primary industry in 1 to 4 words, for example "Developer tools" or "Commercial real estate".',
    },
    businessModel: {
      type: 'string',
      description: 'Who the company sells to.',
      enum: BUSINESS_MODEL_VALUES,
    },
    pricingModel: {
      type: 'string',
      description:
        'How the company charges. Use CONTACT_SALES when prices are only available on request, UNKNOWN when the page says nothing about pricing.',
      enum: PRICING_MODEL_VALUES,
    },
    startingPrice: {
      type: 'string',
      description:
        'Lowest paid price exactly as shown, with currency and period, for example "$29/month". Empty when no price is shown.',
    },
    products: {
      type: 'string',
      description:
        'Main products or services, comma-separated, at most 6 short names.',
    },
    targetCustomers: {
      type: 'string',
      description:
        'Who the company sells to, in one short phrase, for example "Mid-market SaaS teams in Europe".',
    },
    foundedYear: {
      type: 'number',
      description: 'Year the company was founded, 0 when not stated.',
    },
    employeeCount: {
      type: 'number',
      description:
        'Number of employees when the page states it, 0 otherwise. Do not guess.',
    },
    headquartersCity: {
      type: 'string',
      description: 'City of the headquarters or main office.',
    },
    headquartersCountry: {
      type: 'string',
      description: 'Country of the headquarters or main office.',
    },
    contactEmails: {
      type: 'string',
      description:
        'Public contact email addresses shown on the page, comma-separated.',
    },
    contactPhone: {
      type: 'string',
      description:
        'Main public phone number, in international format if shown.',
    },
    linkedinUrl: {
      type: 'string',
      description: 'URL of the company LinkedIn page.',
    },
    xUrl: {
      type: 'string',
      description: 'URL of the company X (Twitter) profile.',
    },
  },
};

export const PEOPLE_SCHEMA: ExtractionSchema = {
  prompt:
    'List the people who work at this company and are named on the page (team, leadership, founders, board). Skip customers, investors, testimonial authors and job openings.',
  fields: {
    people: {
      type: 'objectList',
      description: 'People named on the page who work at the company.',
      itemProperties: {
        name: { type: 'string', description: 'Full name' },
        title: { type: 'string', description: 'Job title or role' },
        linkedinUrl: {
          type: 'string',
          description: 'LinkedIn profile URL when linked',
        },
        email: { type: 'string', description: 'Email address when shown' },
      },
    },
  },
};

export const CAREERS_SCHEMA: ExtractionSchema = {
  prompt:
    'Count the open job positions listed on this careers page. Count each distinct role once.',
  fields: {
    openRoleCount: {
      type: 'number',
      description: 'Number of open positions listed, 0 when none.',
      allowZero: true,
    },
    roleTitles: {
      type: 'string',
      description: 'Titles of up to 15 open positions, comma-separated.',
    },
  },
};
