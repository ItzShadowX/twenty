import { isNonEmptyString, isString } from '@sniptt/guards';

import {
  guessEmail,
  inferEmailPattern,
  splitFullName,
} from 'src/enrichment/email-pattern';
import { resolveKeyPages } from 'src/enrichment/discover-key-pages';
import { getExtractedList } from 'src/extraction/extraction-schema';
import { PEOPLE_SCHEMA } from 'src/extraction/extraction-schemas';
import { scrapeWithExtraction } from 'src/extraction/structured-extraction';
import { type FindPeopleInput, type KeyPage } from 'src/types/firecrawl.types';
import {
  createPerson,
  getCompanyById,
  listPeopleByCompany,
  type TwentyPersonRecord,
  upsertCompanyWebScrape,
} from 'src/utils/crm-client';
import { normalizeTargetUrl } from 'src/utils/firecrawl-client';
import { truncateText } from 'src/utils/format-helpers';
import { getSiteHost } from 'src/utils/key-pages';
import { createRunBudget, toErrorMessage } from 'src/utils/run-budget';

const DEFAULT_MAX_PEOPLE = 25;
const MAX_PAGES = 2;
const MIN_PAGE_BUDGET_MS = 8_000;

export type DiscoveredPerson = {
  name: string;
  title?: string;
  linkedinUrl?: string;
  email?: string;
  emailGuess?: string;
  sourceUrl: string;
  status: 'created' | 'existing' | 'failed';
  personId?: string;
};

export type FindPeopleResult = {
  success: boolean;
  status: number;
  message: string;
  error?: string;
  companyId?: string;
  pagesRead?: string[];
  found?: number;
  created?: number;
  existing?: number;
  emailPattern?: string;
  people?: DiscoveredPerson[];
};

const normalizeName = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeLinkedin = (url: string | undefined): string | undefined => {
  if (!isNonEmptyString(url)) {
    return undefined;
  }

  const match = url.match(/linkedin\.com\/in\/([^/?#]+)/i);

  return match ? `https://www.linkedin.com/in/${match[1]}` : undefined;
};

const isValidEmail = (email: string | undefined): email is string =>
  isNonEmptyString(email) &&
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);

const isPlausiblePersonName = (name: string): boolean => {
  const words = name.trim().split(/\s+/);

  return (
    words.length >= 2 &&
    words.length <= 5 &&
    name.length <= 80 &&
    !/\d/.test(name)
  );
};

const personKey = (person: TwentyPersonRecord): string =>
  normalizeName(
    `${person.name?.firstName ?? ''} ${person.name?.lastName ?? ''}`,
  );

const pickTeamPages = (keyPages: KeyPage[], explicitUrl?: string): string[] => {
  if (isNonEmptyString(explicitUrl)) {
    return [normalizeTargetUrl(explicitUrl)];
  }

  return ['TEAM', 'ABOUT']
    .map((type) => keyPages.find((page) => page.type === type)?.url)
    .filter(isString)
    .slice(0, MAX_PAGES);
};

export const findPeopleForCompany = async ({
  companyId,
  url,
  maxPeople = DEFAULT_MAX_PEOPLE,
  keyPages,
  knownEmails = [],
  timeoutMs = 100_000,
}: FindPeopleInput & {
  keyPages?: KeyPage[];
  knownEmails?: string[];
  timeoutMs?: number;
}): Promise<FindPeopleResult> => {
  const remainingMs = createRunBudget(timeoutMs);
  const company = await getCompanyById(companyId);

  if (!company) {
    return {
      success: false,
      status: 404,
      message: 'Company not found.',
      error: 'Company not found.',
    };
  }

  const siteUrl = company.domainName?.primaryLinkUrl?.trim();

  if (!siteUrl) {
    return {
      success: false,
      status: 400,
      message: 'Set a domain on the company before looking for people.',
      error: 'Company has no domain.',
    };
  }

  const homepageUrl = normalizeTargetUrl(siteUrl);
  const domain = getSiteHost(homepageUrl) ?? '';
  const teamPages = pickTeamPages(
    keyPages ??
      (await resolveKeyPages({
        companyId,
        siteUrl: homepageUrl,
        timeoutMs: remainingMs(30_000),
      })),
    url,
  );
  // Small companies often introduce their founders on the homepage instead.
  const pagesToRead = teamPages.length > 0 ? teamPages : [homepageUrl];

  const discovered = new Map<string, Omit<DiscoveredPerson, 'status'>>();
  const pagesRead: string[] = [];

  for (const pageUrl of pagesToRead) {
    if (remainingMs() < MIN_PAGE_BUDGET_MS) {
      break;
    }

    const result = await scrapeWithExtraction({
      url: pageUrl,
      schema: PEOPLE_SCHEMA,
      includeLinks: true,
      onlyMainContent: true,
      timeoutMs: remainingMs(),
    });

    if (!result.success) {
      continue;
    }

    pagesRead.push(pageUrl);

    for (const item of getExtractedList(result.extracted, 'people')) {
      const name = isString(item.name) ? item.name.trim() : '';

      if (!isPlausiblePersonName(name)) {
        continue;
      }

      const key = normalizeName(name);

      if (!discovered.has(key)) {
        const email = isString(item.email)
          ? item.email.trim().toLowerCase()
          : undefined;

        discovered.set(key, {
          name,
          title: isString(item.title)
            ? truncateText(item.title.trim(), 120)
            : undefined,
          linkedinUrl: normalizeLinkedin(
            isString(item.linkedinUrl) ? item.linkedinUrl : undefined,
          ),
          email: isValidEmail(email) ? email : undefined,
          sourceUrl: pageUrl,
        });
      }
    }
  }

  const candidates = [...discovered.values()].slice(
    0,
    Math.min(Math.max(maxPeople, 1), 100),
  );
  const pattern = inferEmailPattern({
    emails: [
      ...knownEmails,
      ...candidates.map((person) => person.email).filter(isString),
    ],
    people: candidates.map((person) => splitFullName(person.name)),
    domain,
  });

  const existingPeople = await listPeopleByCompany(companyId).catch(() => []);
  const existingKeys = new Set(existingPeople.map(personKey));
  const existingLinkedins = new Set(
    existingPeople
      .map((person) =>
        normalizeLinkedin(person.linkedinLink?.primaryLinkUrl ?? undefined),
      )
      .filter(isString),
  );
  const existingEmails = new Set(
    existingPeople
      .map((person) => person.emails?.primaryEmail?.toLowerCase())
      .filter(isString),
  );

  const people: DiscoveredPerson[] = [];

  for (const candidate of candidates) {
    const nameParts = splitFullName(candidate.name);
    const emailGuess =
      !candidate.email && pattern
        ? (guessEmail(pattern, nameParts, domain) ?? undefined)
        : undefined;
    const isExisting =
      existingKeys.has(normalizeName(candidate.name)) ||
      (candidate.linkedinUrl !== undefined &&
        existingLinkedins.has(candidate.linkedinUrl)) ||
      (candidate.email !== undefined && existingEmails.has(candidate.email));

    if (isExisting) {
      people.push({ ...candidate, emailGuess, status: 'existing' });
      continue;
    }

    try {
      const personId = await createPerson({
        name: { firstName: nameParts.firstName, lastName: nameParts.lastName },
        companyId,
        ...(candidate.title ? { jobTitle: candidate.title } : {}),
        ...(candidate.linkedinUrl
          ? {
              linkedinLink: {
                primaryLinkUrl: candidate.linkedinUrl,
                primaryLinkLabel: '',
              },
            }
          : {}),
        ...(candidate.email
          ? { emails: { primaryEmail: candidate.email } }
          : {}),
        firecrawlSourceUrl: candidate.sourceUrl,
        ...(emailGuess ? { firecrawlEmailGuess: emailGuess } : {}),
      });

      existingKeys.add(normalizeName(candidate.name));
      people.push({ ...candidate, emailGuess, status: 'created', personId });
    } catch {
      people.push({ ...candidate, emailGuess, status: 'failed' });
    }
  }

  const created = people.filter((person) => person.status === 'created').length;
  const existing = people.filter(
    (person) => person.status === 'existing',
  ).length;

  await upsertCompanyWebScrape({
    name: truncateText(`People: ${company.name ?? domain}`, 200),
    url: pagesRead[0] ?? homepageUrl,
    operation: 'PEOPLE',
    status: 'COMPLETED',
    summary: `Found ${candidates.length} people on ${pagesRead.length} page(s): ${created} added, ${existing} already in the CRM.`,
    markdown: people
      .map(
        (person) =>
          `- **${person.name}**${person.title ? `, ${person.title}` : ''}${person.email ? ` <${person.email}>` : person.emailGuess ? ` (guess: ${person.emailGuess})` : ''} [${person.status}]`,
      )
      .join('\n'),
    discoveredLinks: pagesRead.join('\n'),
    pageCount: pagesRead.length,
    metadataJson: truncateText(
      JSON.stringify({ emailPattern: pattern?.name, people }),
      10_000,
    ),
    scrapedAt: new Date().toISOString(),
    companyId,
  }).catch(() => undefined);

  return {
    success: true,
    status: 200,
    message:
      candidates.length === 0
        ? `No people found on ${pagesRead.join(', ') || domain}.`
        : `Found ${candidates.length} people: ${created} added, ${existing} already in the CRM.`,
    companyId,
    pagesRead,
    found: candidates.length,
    created,
    existing,
    emailPattern: pattern?.name,
    people,
  };
};

export const handleFindPeople = async (
  input: FindPeopleInput,
): Promise<FindPeopleResult> => {
  try {
    if (!isNonEmptyString(input.companyId?.trim())) {
      return {
        success: false,
        status: 400,
        message: 'companyId is required.',
        error: 'companyId is required.',
      };
    }

    return await findPeopleForCompany({
      ...input,
      companyId: input.companyId.trim(),
    });
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `People discovery failed: ${message}`,
      error: message,
    };
  }
};
