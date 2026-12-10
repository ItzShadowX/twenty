import { isNonEmptyString } from '@sniptt/guards';

import {
  type ExtractedRecord,
  getExtractedNumber,
  getExtractedString,
} from 'src/extraction/extraction-schema';
import { type KeyPageType } from 'src/types/firecrawl.types';
import { type TwentyCompanyRecord } from 'src/utils/crm-client';
import { truncateText } from 'src/utils/format-helpers';

type ProfileSource = KeyPageType;

const FIELD_PRIORITIES: Record<string, ProfileSource[]> = {
  pricingModel: ['PRICING', 'HOMEPAGE', 'PRODUCT', 'ABOUT', 'CONTACT'],
  startingPrice: ['PRICING', 'HOMEPAGE', 'PRODUCT', 'ABOUT', 'CONTACT'],
  contactEmails: ['CONTACT', 'ABOUT', 'HOMEPAGE', 'PRICING', 'PRODUCT'],
  contactPhone: ['CONTACT', 'ABOUT', 'HOMEPAGE', 'PRICING', 'PRODUCT'],
  headquartersCity: ['CONTACT', 'ABOUT', 'HOMEPAGE', 'PRICING', 'PRODUCT'],
  headquartersCountry: ['CONTACT', 'ABOUT', 'HOMEPAGE', 'PRICING', 'PRODUCT'],
  foundedYear: ['ABOUT', 'HOMEPAGE', 'CONTACT', 'PRODUCT', 'PRICING'],
  employeeCount: ['ABOUT', 'HOMEPAGE', 'CONTACT', 'PRODUCT', 'PRICING'],
};

const DEFAULT_PRIORITY: ProfileSource[] = [
  'HOMEPAGE',
  'ABOUT',
  'PRODUCT',
  'PRICING',
  'CONTACT',
];

// Each page answers best for its own topic: pricing from the pricing page, address from contact.
export const mergeProfilesByPage = (
  profiles: Partial<Record<ProfileSource, ExtractedRecord | null>>,
): ExtractedRecord => {
  const merged: ExtractedRecord = {};
  const fieldNames = new Set(
    Object.values(profiles).flatMap((profile) =>
      profile ? Object.keys(profile) : [],
    ),
  );

  for (const fieldName of fieldNames) {
    const priority = FIELD_PRIORITIES[fieldName] ?? DEFAULT_PRIORITY;
    const sources = [
      ...priority,
      ...(Object.keys(profiles) as ProfileSource[]).filter(
        (source) => !priority.includes(source),
      ),
    ];

    for (const source of sources) {
      const value = profiles[source]?.[fieldName];

      if (
        value === undefined ||
        (fieldName === 'pricingModel' && value === 'UNKNOWN')
      ) {
        continue;
      }

      merged[fieldName] = value;
      break;
    }

    if (merged[fieldName] === undefined && fieldName === 'pricingModel') {
      const hasUnknown = Object.values(profiles).some(
        (profile) => profile?.pricingModel === 'UNKNOWN',
      );

      if (hasUnknown) {
        merged.pricingModel = 'UNKNOWN';
      }
    }
  }

  return merged;
};

const splitList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);

const isValidEmail = (email: string): boolean =>
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);

export const collectContactEmails = (
  profile: ExtractedRecord,
  regexEmails: string[],
): string[] =>
  [
    ...new Set(
      [
        ...splitList(getExtractedString(profile, 'contactEmails')),
        ...regexEmails,
      ]
        .map((email) => email.toLowerCase().replace(/^mailto:/, ''))
        .filter(isValidEmail),
    ),
  ].slice(0, 10);

const normalizeSocialUrl = (
  url: string | undefined,
  hostPattern: RegExp,
): string | undefined => {
  if (!isNonEmptyString(url)) {
    return undefined;
  }

  const withProtocol = /^https?:\/\//i.test(url) ? url : `https://${url}`;

  try {
    const parsed = new URL(withProtocol);

    return hostPattern.test(parsed.hostname) ? parsed.toString() : undefined;
  } catch {
    return undefined;
  }
};

export type CompanyProfileFacts = {
  summary?: string;
  industry?: string;
  businessModel?: string;
  pricingModel?: string;
  startingPrice?: string;
  products?: string;
  targetCustomers?: string;
  foundedYear?: number;
  employeeCount?: number;
  headquarters?: string;
  headquartersCity?: string;
  headquartersCountry?: string;
  contactEmails: string[];
  contactPhone?: string;
  linkedinUrl?: string;
  xUrl?: string;
  technologies: string[];
  openRoles?: number;
};

export const buildProfileFacts = ({
  profile,
  regexEmails,
  regexLinkedinUrl,
  regexXUrl,
  technologies,
  openRoles,
  fallbackSummary,
}: {
  profile: ExtractedRecord;
  regexEmails: string[];
  regexLinkedinUrl?: string;
  regexXUrl?: string;
  technologies: string[];
  openRoles?: number;
  fallbackSummary?: string;
}): CompanyProfileFacts => {
  const headquartersCity = getExtractedString(profile, 'headquartersCity');
  const headquartersCountry = getExtractedString(
    profile,
    'headquartersCountry',
  );
  const foundedYear = getExtractedNumber(profile, 'foundedYear');
  const currentYear = new Date().getFullYear();

  return {
    summary: getExtractedString(profile, 'summary') ?? fallbackSummary,
    industry: getExtractedString(profile, 'industry'),
    businessModel: getExtractedString(profile, 'businessModel'),
    pricingModel: getExtractedString(profile, 'pricingModel'),
    startingPrice: getExtractedString(profile, 'startingPrice'),
    products: getExtractedString(profile, 'products'),
    targetCustomers: getExtractedString(profile, 'targetCustomers'),
    foundedYear:
      foundedYear && foundedYear >= 1800 && foundedYear <= currentYear
        ? Math.round(foundedYear)
        : undefined,
    employeeCount: getExtractedNumber(profile, 'employeeCount'),
    headquarters:
      [headquartersCity, headquartersCountry].filter(Boolean).join(', ') ||
      undefined,
    headquartersCity,
    headquartersCountry,
    contactEmails: collectContactEmails(profile, regexEmails),
    contactPhone: getExtractedString(profile, 'contactPhone'),
    linkedinUrl:
      normalizeSocialUrl(
        getExtractedString(profile, 'linkedinUrl'),
        /linkedin\.com$/i,
      ) ?? regexLinkedinUrl,
    xUrl:
      normalizeSocialUrl(
        getExtractedString(profile, 'xUrl'),
        /(^|\.)(x|twitter)\.com$/i,
      ) ?? regexXUrl,
    technologies,
    openRoles,
  };
};

// Fills app fields from the latest run and standard fields only when they are empty.
export const buildCompanyPatch = (
  company: TwentyCompanyRecord,
  facts: CompanyProfileFacts,
): Record<string, unknown> => {
  const patch: Record<string, unknown> = {};
  const setText = (field: string, value: string | undefined, max = 2_000) => {
    if (isNonEmptyString(value)) {
      patch[field] = truncateText(value, max);
    }
  };

  setText('firecrawlSummary', facts.summary, 1_500);
  setText('firecrawlIndustry', facts.industry, 120);
  setText('firecrawlStartingPrice', facts.startingPrice, 120);
  setText('firecrawlProducts', facts.products, 500);
  setText('firecrawlTargetCustomers', facts.targetCustomers, 300);
  setText('firecrawlHeadquarters', facts.headquarters, 200);
  setText('firecrawlContactPhone', facts.contactPhone, 60);

  if (facts.businessModel) {
    patch.firecrawlBusinessModel = facts.businessModel;
  }

  if (facts.pricingModel) {
    patch.firecrawlPricingModel = facts.pricingModel;
  }

  if (facts.foundedYear) {
    patch.firecrawlFoundedYear = facts.foundedYear;
  }

  if (facts.employeeCount) {
    patch.firecrawlEmployeeCount = Math.round(facts.employeeCount);
  }

  if (facts.contactEmails.length > 0) {
    patch.firecrawlContactEmails = facts.contactEmails.join(', ');
  }

  if (facts.technologies.length > 0) {
    patch.firecrawlTechnologies = facts.technologies.join(', ');
  }

  if (typeof facts.openRoles === 'number') {
    patch.firecrawlOpenRoles = facts.openRoles;
  }

  if (
    facts.linkedinUrl &&
    'linkedinLink' in company &&
    !company.linkedinLink?.primaryLinkUrl
  ) {
    patch.linkedinLink = {
      primaryLinkUrl: facts.linkedinUrl,
      primaryLinkLabel: 'LinkedIn',
    };
  }

  if (facts.xUrl && 'xLink' in company && !company.xLink?.primaryLinkUrl) {
    patch.xLink = { primaryLinkUrl: facts.xUrl, primaryLinkLabel: 'X' };
  }

  if (facts.employeeCount && 'employees' in company && !company.employees) {
    patch.employees = Math.round(facts.employeeCount);
  }

  if (
    (facts.headquartersCity || facts.headquartersCountry) &&
    'address' in company &&
    !company.address?.addressCity &&
    !company.address?.addressCountry
  ) {
    patch.address = {
      ...company.address,
      addressCity: facts.headquartersCity ?? '',
      addressCountry: facts.headquartersCountry ?? '',
    };
  }

  return patch;
};
