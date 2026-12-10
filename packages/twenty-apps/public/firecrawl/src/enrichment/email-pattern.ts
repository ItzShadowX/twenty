type NameParts = { firstName: string; lastName: string };

type EmailPattern = {
  name: string;
  build: (parts: NameParts) => string;
};

const asciiLower = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

const EMAIL_PATTERNS: EmailPattern[] = [
  {
    name: 'first.last',
    build: ({ firstName, lastName }) => `${firstName}.${lastName}`,
  },
  {
    name: 'firstlast',
    build: ({ firstName, lastName }) => `${firstName}${lastName}`,
  },
  {
    name: 'first_last',
    build: ({ firstName, lastName }) => `${firstName}_${lastName}`,
  },
  {
    name: 'flast',
    build: ({ firstName, lastName }) => `${firstName[0]}${lastName}`,
  },
  {
    name: 'f.last',
    build: ({ firstName, lastName }) => `${firstName[0]}.${lastName}`,
  },
  {
    name: 'firstl',
    build: ({ firstName, lastName }) => `${firstName}${lastName[0]}`,
  },
  {
    name: 'last.first',
    build: ({ firstName, lastName }) => `${lastName}.${firstName}`,
  },
  { name: 'first', build: ({ firstName }) => firstName },
];

const normalizeParts = (parts: NameParts): NameParts | null => {
  const firstName = asciiLower(parts.firstName);
  const lastName = asciiLower(parts.lastName.split(/\s+/).pop() ?? '');

  return firstName && lastName ? { firstName, lastName } : null;
};

// Infers the address pattern only from a real address that matches a known person.
export const inferEmailPattern = ({
  emails,
  people,
  domain,
}: {
  emails: string[];
  people: NameParts[];
  domain: string;
}): EmailPattern | null => {
  const domainEmails = emails
    .map((email) => email.toLowerCase())
    .filter((email) => email.endsWith(`@${domain}`))
    .map((email) => email.split('@')[0]);

  for (const person of people) {
    const parts = normalizeParts(person);

    if (!parts) {
      continue;
    }

    for (const pattern of EMAIL_PATTERNS) {
      // A bare first name also matches generic inboxes, so it needs a full-name pattern to agree.
      if (pattern.name === 'first') {
        continue;
      }

      if (domainEmails.includes(pattern.build(parts))) {
        return pattern;
      }
    }
  }

  return null;
};

export const guessEmail = (
  pattern: EmailPattern,
  person: NameParts,
  domain: string,
): string | null => {
  const parts = normalizeParts(person);

  return parts ? `${pattern.build(parts)}@${domain}` : null;
};

export const splitFullName = (fullName: string): NameParts => {
  const cleaned = fullName
    .replace(/\b(dr|mr|mrs|ms|prof)\.?\s+/gi, '')
    .replace(/,.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const [firstName = '', ...rest] = cleaned.split(' ');

  return { firstName, lastName: rest.join(' ') };
};
