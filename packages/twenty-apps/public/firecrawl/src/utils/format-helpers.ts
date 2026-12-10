import {
  type FirecrawlDocument,
  type FirecrawlMapLink,
  type FirecrawlSearchApiResponse,
  type FirecrawlSearchItem,
} from 'src/types/firecrawl.types';

const MAX_STORED_MARKDOWN_LENGTH = 50_000;
const MAX_SUMMARY_LENGTH = 600;
const MAX_STORED_LINKS = 250;

export const isValidEmail = (email: string | undefined): email is string =>
  typeof email === 'string' &&
  /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);

export const truncateText = (text: string, maxLength: number): string => {
  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength - 3)}...`;
};

export const extractSummaryFromMarkdown = (
  markdown?: string,
  fallbackDescription?: string,
): string => {
  if (fallbackDescription?.trim()) {
    return truncateText(fallbackDescription.trim(), MAX_SUMMARY_LENGTH);
  }

  if (!markdown?.trim()) {
    return '';
  }

  const cleaned = markdown
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[`*_~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return truncateText(cleaned, MAX_SUMMARY_LENGTH);
};

export const normalizeMapLinks = (
  links?: FirecrawlMapLink[],
): { url: string; title?: string; description?: string }[] => {
  if (!Array.isArray(links)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: { url: string; title?: string; description?: string }[] =
    [];

  for (const item of links) {
    const entry = typeof item === 'string' ? { url: item } : item;

    if (!entry?.url || seen.has(entry.url)) {
      continue;
    }

    seen.add(entry.url);
    normalized.push({
      url: entry.url,
      title: entry.title,
      description: entry.description,
    });
  }

  return normalized;
};

export const normalizeSearchResults = (
  response: FirecrawlSearchApiResponse,
): FirecrawlSearchItem[] => {
  if (!response.data) {
    return [];
  }

  if (Array.isArray(response.data)) {
    return response.data;
  }

  return [...(response.data.web ?? []), ...(response.data.news ?? [])];
};

export const combineCrawledDocumentsMarkdown = (
  documents: FirecrawlDocument[],
): string => {
  const sections = documents.map((doc, index) => {
    const title =
      doc.metadata?.title || doc.metadata?.sourceURL || `Page ${index + 1}`;
    const sourceUrl = doc.metadata?.sourceURL || doc.metadata?.url || '';
    const header = sourceUrl
      ? `## ${title}\nSource: ${sourceUrl}\n\n`
      : `## ${title}\n\n`;

    return `${header}${(doc.markdown ?? '').trim()}`;
  });

  return truncateText(sections.join('\n\n---\n\n'), MAX_STORED_MARKDOWN_LENGTH);
};

export const formatLinksForStorage = (links: string[]): string =>
  Array.from(new Set(links.filter(Boolean)))
    .slice(0, MAX_STORED_LINKS)
    .join('\n');

export const extractSocialLinksAndEmails = (
  links: string[],
  markdown: string,
): {
  linkedinUrl?: string;
  xUrl?: string;
  emails: string[];
} => {
  const allUrls = [...links];
  const urlMatches = markdown.match(/https?:\/\/[^\s)>"']+/g) ?? [];

  for (const match of urlMatches) {
    allUrls.push(match);
  }

  let linkedinUrl: string | undefined;
  let xUrl: string | undefined;

  for (const url of allUrls) {
    const lower = url.toLowerCase();

    if (!linkedinUrl && lower.includes('linkedin.com/company/')) {
      linkedinUrl = url.replace(/[.,;]+$/, '');
    }

    if (
      !xUrl &&
      /^https?:\/\/(www\.)?(twitter|x)\.com\/[a-z0-9_]{1,15}\/?(\?|$)/i.test(
        lower,
      ) &&
      !/\/(intent|share|home|search|hashtag|i)\b/.test(lower)
    ) {
      xUrl = url.replace(/[.,;]+$/, '');
    }
  }

  const emailMatches =
    markdown.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  const emails = Array.from(
    new Set(
      emailMatches
        .map((email) => email.toLowerCase())
        .filter(
          (email) =>
            !email.endsWith('.png') &&
            !email.endsWith('.jpg') &&
            !email.endsWith('.svg') &&
            !email.includes('example.com'),
        ),
    ),
  ).slice(0, 10);

  return { linkedinUrl, xUrl, emails };
};

export const extractHostnameLabel = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 60);
  }
};
