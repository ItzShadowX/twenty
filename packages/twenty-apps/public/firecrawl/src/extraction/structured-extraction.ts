import { isNonEmptyString } from '@sniptt/guards';
import { kv } from 'twenty-sdk/logic-function';
import { isDefined } from 'twenty-sdk/utils';

import {
  type ExtractedRecord,
  type ExtractionSchema,
  parseExtraction,
  toFirecrawlJsonSchema,
  toTwentyResponseSchema,
} from 'src/extraction/extraction-schema';
import {
  type FirecrawlDocument,
  type FirecrawlJsonFormat,
} from 'src/types/firecrawl.types';
import { getAutomationSettings } from 'src/utils/automation-settings';
import { firecrawlScrape } from 'src/utils/firecrawl-client';
import { generateWithTimeout } from 'src/utils/generate-with-timeout';
import { toErrorMessage } from 'src/utils/run-budget';

export type ResolvedExtractionEngine = 'firecrawl' | 'twenty';

export type ScrapeWithExtractionResult =
  | {
      success: true;
      document: FirecrawlDocument;
      extracted: ExtractedRecord | null;
      engine: ResolvedExtractionEngine;
      extractionError?: string;
    }
  | { success: false; error: string };

const FIRECRAWL_JSON_UNAVAILABLE_KEY = 'firecrawl-json-unavailable-until';
const FIRECRAWL_JSON_RETRY_AFTER_MS = 6 * 60 * 60 * 1000;
const MAX_TEXT_FOR_AI = 40_000;
const MIN_STEP_TIMEOUT_MS = 5_000;
const DEFAULT_AI_TIMEOUT_MS = 60_000;
const JSON_MODE_ERROR_PATTERN =
  /openai|llm|model|api[ _-]?key|json|extract|schema|unauthorized|not configured/i;

export const buildJsonFormat = (
  schema: ExtractionSchema,
): FirecrawlJsonFormat => ({
  type: 'json',
  schema: toFirecrawlJsonSchema(schema),
  prompt: schema.prompt,
});

const isFirecrawlJsonMarkedUnavailable = async (): Promise<boolean> => {
  try {
    const until = await kv.get<string>(FIRECRAWL_JSON_UNAVAILABLE_KEY);

    return isNonEmptyString(until) && new Date(until).getTime() > Date.now();
  } catch {
    return false;
  }
};

const markFirecrawlJsonUnavailable = async (): Promise<void> => {
  try {
    await kv.set(
      FIRECRAWL_JSON_UNAVAILABLE_KEY,
      new Date(Date.now() + FIRECRAWL_JSON_RETRY_AFTER_MS).toISOString(),
    );
  } catch {
    // Without the marker the next run simply tries Firecrawl JSON again.
  }
};

export const clearFirecrawlJsonUnavailable = async (): Promise<void> => {
  try {
    await kv.delete(FIRECRAWL_JSON_UNAVAILABLE_KEY);
  } catch {
    // Nothing to clear.
  }
};

// Which engine scrapes should ask for: Firecrawl JSON unless settings or a recent failure rule it out.
export const resolvePreferredEngine =
  async (): Promise<ResolvedExtractionEngine> => {
    const { extractionEngine } = getAutomationSettings();

    if (extractionEngine === 'firecrawl' || extractionEngine === 'twenty') {
      return extractionEngine;
    }

    return (await isFirecrawlJsonMarkedUnavailable()) ? 'twenty' : 'firecrawl';
  };

export const extractFromText = async ({
  text,
  schema,
  context,
  timeoutMs,
}: {
  text: string;
  schema: ExtractionSchema;
  context?: string;
  timeoutMs?: number;
}): Promise<{ extracted: ExtractedRecord | null; error?: string }> => {
  if (!text.trim()) {
    return { extracted: null, error: 'Nothing to extract from.' };
  }

  try {
    const result = await generateWithTimeout(
      {
        input: `${context ? `${context}\n\n` : ''}${text.slice(0, MAX_TEXT_FOR_AI)}`,
        instructions: `${schema.prompt}\nAnswer only from the content provided.`,
        responseFormat: {
          type: 'json',
          schema: toTwentyResponseSchema(schema),
        },
      },
      timeoutMs,
    );

    if (!result.success || !result.object) {
      return {
        extracted: null,
        error: result.error ?? 'The AI model returned no structured answer.',
      };
    }

    return { extracted: parseExtraction(schema, result.object) };
  } catch (error) {
    return { extracted: null, error: toErrorMessage(error) };
  }
};

type ScrapeOptions = {
  url: string;
  schema: ExtractionSchema;
  includeLinks?: boolean;
  includeRawHtml?: boolean;
  onlyMainContent?: boolean;
  timeoutMs?: number;
  aiTimeoutMs?: number;
  // Scrape only and leave extraction to the caller, for example to extract once over several pages.
  skipTwentyExtraction?: boolean;
};

const extractWithTwenty = async (
  document: FirecrawlDocument,
  options: ScrapeOptions,
): Promise<ScrapeWithExtractionResult> => {
  if (options.skipTwentyExtraction) {
    return { success: true, document, extracted: null, engine: 'twenty' };
  }

  const { extracted, error } = await extractFromText({
    text: document.markdown ?? '',
    schema: options.schema,
    context: `Source: ${options.url}`,
    timeoutMs: options.aiTimeoutMs,
  });

  return {
    success: true,
    document,
    extracted,
    engine: 'twenty',
    extractionError: error,
  };
};

const scrapePlain = async (
  options: ScrapeOptions,
): Promise<FirecrawlDocument | string> => {
  try {
    const response = await firecrawlScrape({
      url: options.url,
      includeLinks: options.includeLinks,
      includeRawHtml: options.includeRawHtml,
      onlyMainContent: options.onlyMainContent,
      timeoutMs: options.timeoutMs,
    });

    return response.success && response.data
      ? response.data
      : (response.error ?? `Could not scrape ${options.url}`);
  } catch (error) {
    return toErrorMessage(error);
  }
};

export const scrapeWithExtraction = async (
  options: ScrapeOptions,
): Promise<ScrapeWithExtractionResult> => {
  const { extractionEngine } = getAutomationSettings();
  const preferredEngine = await resolvePreferredEngine();
  const deadline = isDefined(options.timeoutMs)
    ? Date.now() + options.timeoutMs
    : undefined;

  // A fallback scrape and the AI step share the caller's timeout instead of each getting a fresh one.
  const withRemainingTime = (): ScrapeOptions => {
    if (deadline === undefined) {
      return options;
    }

    const leftMs = Math.max(deadline - Date.now(), MIN_STEP_TIMEOUT_MS);

    return {
      ...options,
      timeoutMs: leftMs,
      aiTimeoutMs:
        options.aiTimeoutMs ?? Math.min(leftMs, DEFAULT_AI_TIMEOUT_MS),
    };
  };

  if (preferredEngine === 'twenty') {
    const document = await scrapePlain(options);

    return typeof document === 'string'
      ? { success: false, error: document }
      : extractWithTwenty(document, withRemainingTime());
  }

  let jsonError: string;

  try {
    const response = await firecrawlScrape({
      url: options.url,
      includeLinks: options.includeLinks,
      includeRawHtml: options.includeRawHtml,
      onlyMainContent: options.onlyMainContent,
      jsonFormat: buildJsonFormat(options.schema),
      timeoutMs: options.timeoutMs,
    });

    if (response.success && response.data) {
      const extracted = parseExtraction(options.schema, response.data.json);

      if (extracted || extractionEngine === 'firecrawl') {
        return {
          success: true,
          document: response.data,
          extracted,
          engine: 'firecrawl',
          extractionError: extracted
            ? undefined
            : 'Firecrawl returned no JSON. Check the LLM settings of your Firecrawl instance.',
        };
      }

      await markFirecrawlJsonUnavailable();

      return extractWithTwenty(response.data, withRemainingTime());
    }

    jsonError = response.error ?? `Could not scrape ${options.url}`;
  } catch (error) {
    jsonError = toErrorMessage(error);
  }

  if (extractionEngine === 'firecrawl') {
    return { success: false, error: jsonError };
  }

  const document = await scrapePlain(withRemainingTime());

  if (typeof document === 'string') {
    return { success: false, error: jsonError };
  }

  // Timeouts and network errors are often transient, so only LLM errors disable JSON mode.
  if (JSON_MODE_ERROR_PATTERN.test(jsonError)) {
    await markFirecrawlJsonUnavailable();
  }

  return extractWithTwenty(document, withRemainingTime());
};
