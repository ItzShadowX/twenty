import { isString } from '@sniptt/guards';

import {
  type ContentDiff,
  formatDiffForReview,
} from 'src/monitoring/content-diff';
import {
  type TrackedPageType,
  type WebSignalImportance,
  type WebSignalType,
} from 'src/types/firecrawl.types';
import { TRACKED_PAGE_TYPE_LABELS } from 'src/utils/key-pages';
import { truncateText } from 'src/utils/format-helpers';
import { generateWithTimeout } from 'src/utils/generate-with-timeout';

export type ChangeJudgement = {
  meaningful: boolean;
  signalType: WebSignalType;
  importance: WebSignalImportance;
  title: string;
  summary: string;
  judgedBy: 'ai' | 'rules';
};

const SIGNAL_TYPES: WebSignalType[] = [
  'PRICING_CHANGE',
  'HIRING_CHANGE',
  'PRODUCT_LAUNCH',
  'FUNDING',
  'LEADERSHIP_CHANGE',
  'PARTNERSHIP',
  'ACQUISITION',
  'NEWS',
  'CONTENT_CHANGE',
];

const IMPORTANCE_VALUES: WebSignalImportance[] = ['HIGH', 'MEDIUM', 'LOW'];

const DEFAULT_SIGNAL_TYPE_BY_PAGE: Record<TrackedPageType, WebSignalType> = {
  HOMEPAGE: 'CONTENT_CHANGE',
  PRICING: 'PRICING_CHANGE',
  CAREERS: 'HIRING_CHANGE',
  BLOG: 'NEWS',
  NEWS: 'NEWS',
  CHANGELOG: 'PRODUCT_LAUNCH',
  PRODUCT: 'PRODUCT_LAUNCH',
  TEAM: 'LEADERSHIP_CHANGE',
  OTHER: 'CONTENT_CHANGE',
};

const DEFAULT_IMPORTANCE_BY_PAGE: Record<TrackedPageType, WebSignalImportance> =
  {
    HOMEPAGE: 'LOW',
    PRICING: 'HIGH',
    CAREERS: 'MEDIUM',
    BLOG: 'LOW',
    NEWS: 'MEDIUM',
    CHANGELOG: 'MEDIUM',
    PRODUCT: 'MEDIUM',
    TEAM: 'MEDIUM',
    OTHER: 'LOW',
  };

export const judgeChangeByRules = ({
  pageType,
  companyName,
  diff,
}: {
  pageType: TrackedPageType;
  companyName: string;
  diff: ContentDiff;
}): ChangeJudgement => {
  const label = TRACKED_PAGE_TYPE_LABELS[pageType];
  const highlights = (diff.added.length > 0 ? diff.added : diff.removed).slice(
    0,
    3,
  );

  return {
    meaningful: !diff.isTrivial && diff.added.length + diff.removed.length >= 2,
    signalType: DEFAULT_SIGNAL_TYPE_BY_PAGE[pageType],
    importance: DEFAULT_IMPORTANCE_BY_PAGE[pageType],
    title: truncateText(
      `${companyName}: ${label.toLowerCase()} page changed`,
      200,
    ),
    summary: truncateText(
      `${diff.added.length} line(s) added, ${diff.removed.length} removed. ${highlights.join(' · ')}`,
      600,
    ),
    judgedBy: 'rules',
  };
};

export const judgeChange = async ({
  pageType,
  url,
  companyName,
  diff,
}: {
  pageType: TrackedPageType;
  url: string;
  companyName: string;
  diff: ContentDiff;
}): Promise<ChangeJudgement> => {
  const fallback = judgeChangeByRules({ pageType, companyName, diff });

  try {
    const result = await generateWithTimeout({
      input: `Company: ${companyName}\nPage: ${TRACKED_PAGE_TYPE_LABELS[pageType]} (${url})\n\nChanged lines since the last check ("-" removed, "+" added):\n${formatDiffForReview(diff)}`,
      instructions:
        'You review changes on a company web page for a sales team. Decide if the change is meaningful for someone selling to or competing with this company: new or changed prices, plans, products, features, open roles, leadership, funding, partnerships or announcements. Reordered navigation, wording tweaks, dates, counters and cookie banners are not meaningful. Write the title and summary plainly, stating what changed with concrete values.',
      responseFormat: {
        type: 'json',
        schema: {
          type: 'object',
          properties: {
            meaningful: {
              type: 'boolean',
              description: 'Whether the change matters to a sales team.',
            },
            signalType: {
              type: 'string',
              description: `One of: ${SIGNAL_TYPES.join(', ')}.`,
            },
            importance: {
              type: 'string',
              description: 'One of: HIGH, MEDIUM, LOW.',
            },
            title: {
              type: 'string',
              description:
                'Short headline, under 90 characters, naming the company.',
            },
            summary: {
              type: 'string',
              description:
                'One or two sentences on what changed, with before and after values when relevant.',
            },
          },
          required: [
            'meaningful',
            'signalType',
            'importance',
            'title',
            'summary',
          ],
          additionalProperties: false,
        },
      },
    });

    const answer = result.success ? result.object : null;

    if (!answer || typeof answer.meaningful !== 'boolean') {
      return fallback;
    }

    const signalType =
      SIGNAL_TYPES.find((type) => type === answer.signalType) ??
      fallback.signalType;
    const importance =
      IMPORTANCE_VALUES.find((value) => value === answer.importance) ??
      fallback.importance;

    return {
      meaningful: answer.meaningful,
      signalType,
      importance,
      title: truncateText(
        isString(answer.title) && answer.title.trim()
          ? answer.title.trim()
          : fallback.title,
        200,
      ),
      summary: truncateText(
        isString(answer.summary) && answer.summary.trim()
          ? answer.summary.trim()
          : fallback.summary,
        1_000,
      ),
      judgedBy: 'ai',
    };
  } catch {
    return fallback;
  }
};
