import { isNonEmptyString } from '@sniptt/guards';

import { COMPANY_PROFILE_SCHEMA } from 'src/extraction/extraction-schemas';
import {
  parseExtraction,
  type ExtractedRecord,
} from 'src/extraction/extraction-schema';
import {
  buildJsonFormat,
  clearFirecrawlJsonUnavailable,
  extractFromText,
} from 'src/extraction/structured-extraction';
import {
  firecrawlScrape,
  normalizeTargetUrl,
} from 'src/utils/firecrawl-client';
import { toErrorMessage } from 'src/utils/run-budget';

type EngineCheck = {
  working: boolean;
  fieldsFound: number;
  error?: string;
  sample?: ExtractedRecord;
};

export type TestExtractionResult = {
  success: boolean;
  status: number;
  message: string;
  error?: string;
  url?: string;
  firecrawl?: EngineCheck;
  twenty?: EngineCheck;
};

const countFields = (record: ExtractedRecord | null): number =>
  record === null
    ? 0
    : Object.values(record).filter((value) =>
        Array.isArray(value) ? value.length > 0 : value !== undefined,
      ).length;

const toCheck = (
  record: ExtractedRecord | null,
  error?: string,
): EngineCheck => {
  const fieldsFound = countFields(record);

  return {
    working: fieldsFound > 0,
    fieldsFound,
    error: fieldsFound > 0 ? undefined : (error ?? 'No fields were extracted.'),
    sample: record ?? undefined,
  };
};

export const testExtraction = async (
  rawUrl: string,
): Promise<TestExtractionResult> => {
  if (!isNonEmptyString(rawUrl?.trim())) {
    return {
      success: false,
      status: 400,
      message: 'url is required.',
      error: 'url is required.',
    };
  }

  const url = normalizeTargetUrl(rawUrl);
  let markdown = '';
  let firecrawl: EngineCheck;

  try {
    const response = await firecrawlScrape({
      url,
      includeLinks: false,
      jsonFormat: buildJsonFormat(COMPANY_PROFILE_SCHEMA),
      timeoutMs: 60_000,
    });

    markdown = response.data?.markdown ?? '';
    firecrawl =
      response.success && response.data?.json
        ? toCheck(parseExtraction(COMPANY_PROFILE_SCHEMA, response.data.json))
        : toCheck(
            null,
            response.error ??
              'Firecrawl returned no JSON. Its LLM key is probably not configured.',
          );
  } catch (error) {
    firecrawl = toCheck(null, toErrorMessage(error));
  }

  if (!isNonEmptyString(markdown)) {
    const plain = await firecrawlScrape({
      url,
      includeLinks: false,
      timeoutMs: 60_000,
    }).catch(() => null);

    markdown = plain?.data?.markdown ?? '';
  }

  const twentyResult = isNonEmptyString(markdown)
    ? await extractFromText({
        text: markdown,
        schema: COMPANY_PROFILE_SCHEMA,
        context: `Source: ${url}`,
      })
    : { extracted: null, error: 'Could not read the page.' };
  const twenty = toCheck(twentyResult.extracted, twentyResult.error);

  if (firecrawl.working) {
    await clearFirecrawlJsonUnavailable();
  }

  const working = [
    firecrawl.working ? 'Firecrawl JSON' : null,
    twenty.working ? 'Twenty AI' : null,
  ].filter(isNonEmptyString);

  return {
    success: working.length > 0,
    status: working.length > 0 ? 200 : 502,
    message:
      working.length > 0
        ? `Extraction works with ${working.join(' and ')}.`
        : 'Neither extraction engine returned data for this page.',
    error: working.length > 0 ? undefined : (firecrawl.error ?? twenty.error),
    url,
    firecrawl,
    twenty,
  };
};
