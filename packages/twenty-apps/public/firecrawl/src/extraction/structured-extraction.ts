import { isNonEmptyString } from '@sniptt/guards';
import { kv } from 'twenty-sdk/logic-function';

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
const JSON_MODE_ERROR_PATTERN =
  /openai|llm|model|api[ _-]?key|json|extract|schema|unauthorized|not configured/i;

const toErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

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
}: {
  text: string;
  schema: ExtractionSchema;
  context?: string;
}): Promise<{ extracted: ExtractedRecord | null; error?: string }> => {
  if (!text.trim()) {
    return { extracted: null, error: 'Nothing to extract from.' };
  }

  try {
    const result = await generateWithTimeout({
      input: `${context ? `${context}\n\n` : ''}${text.slice(0, MAX_TEXT_FOR_AI)}`,
      instructions: `${schema.prompt}\nAnswer only from the content provided.`,
      responseFormat: { type: 'json', schema: toTwentyResponseSchema(schema) },
    });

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

  if (preferredEngine === 'twenty') {
    const document = await scrapePlain(options);

    return typeof document === 'string'
      ? { success: false, error: document }
      : extractWithTwenty(document, options);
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

      return extractWithTwenty(response.data, options);
    }

    jsonError = response.error ?? `Could not scrape ${options.url}`;
  } catch (error) {
    jsonError = toErrorMessage(error);
  }

  if (extractionEngine === 'firecrawl') {
    return { success: false, error: jsonError };
  }

  const document = await scrapePlain(options);

  if (typeof document === 'string') {
    return { success: false, error: jsonError };
  }

  // Timeouts and network errors are often transient, so only LLM errors disable JSON mode.
  if (JSON_MODE_ERROR_PATTERN.test(jsonError)) {
    await markFirecrawlJsonUnavailable();
  }

  return extractWithTwenty(document, options);
};
