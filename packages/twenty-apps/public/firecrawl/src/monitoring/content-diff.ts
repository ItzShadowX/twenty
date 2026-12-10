const VOLATILE_LINE_PATTERNS = [
  /\b\d+\s+(seconds?|minutes?|hours?|days?|weeks?|months?)\s+ago\b/i,
  /^(©|\(c\)|copyright)\s/i,
  /\b(cookie|cookies)\b.*\b(accept|consent|preferences)\b/i,
  /^\s*(skip to (main )?content|back to top)\s*$/i,
];

export const MAX_SNAPSHOT_LENGTH = 50_000;

// Hashes and diffs must use the same text the snapshot stores, or long pages always look changed.
export const limitSnapshot = (normalized: string): string => {
  if (normalized.length <= MAX_SNAPSHOT_LENGTH) {
    return normalized;
  }

  const cut = normalized.slice(0, MAX_SNAPSHOT_LENGTH);
  const lastLineBreak = cut.lastIndexOf('\n');

  return lastLineBreak > 0 ? cut.slice(0, lastLineBreak) : cut;
};
const TRIVIAL_CHANGE_CHARACTERS = 40;

// Strips what changes on every load (image URLs, tracking links, relative dates) so only content counts.
export const normalizeForComparison = (markdown: string): string =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .split('\n')
    .map((line) =>
      line
        .replace(/[*_`>#|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((line) => line.length > 1)
    .filter(
      (line) => !VOLATILE_LINE_PATTERNS.some((pattern) => pattern.test(line)),
    )
    .join('\n');

export const hashContent = async (content: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(content),
  );

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
};

export type ContentDiff = {
  added: string[];
  removed: string[];
  changedCharacters: number;
  isTrivial: boolean;
};

const countLines = (lines: string[]): Map<string, number> => {
  const counts = new Map<string, number>();

  for (const line of lines) {
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }

  return counts;
};

const subtractLines = (
  lines: string[],
  other: Map<string, number>,
): string[] => {
  const remaining = new Map(other);
  const result: string[] = [];

  for (const line of lines) {
    const count = remaining.get(line) ?? 0;

    if (count > 0) {
      remaining.set(line, count - 1);
    } else {
      result.push(line);
    }
  }

  return result;
};

export const diffContent = (previous: string, current: string): ContentDiff => {
  const previousLines = previous.split('\n').filter(Boolean);
  const currentLines = current.split('\n').filter(Boolean);
  const added = subtractLines(currentLines, countLines(previousLines));
  const removed = subtractLines(previousLines, countLines(currentLines));
  const changedCharacters = [...added, ...removed].reduce(
    (total, line) => total + line.length,
    0,
  );

  return {
    added,
    removed,
    changedCharacters,
    isTrivial: changedCharacters < TRIVIAL_CHANGE_CHARACTERS,
  };
};

export const formatDiffForReview = (
  diff: ContentDiff,
  maxLength = 6_000,
): string => {
  const lines = [
    ...diff.removed.map((line) => `- ${line}`),
    ...diff.added.map((line) => `+ ${line}`),
  ].join('\n');

  return lines.length > maxLength ? `${lines.slice(0, maxLength)}\n…` : lines;
};
