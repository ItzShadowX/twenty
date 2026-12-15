import { isNumber, isObject } from '@sniptt/guards';

import { PDL_BASE_URL } from 'src/constants/pdl-base-url';
import { parsePdlItem } from 'src/logic-functions/utils/parse-pdl-item';
import { runWithPdlApiKeyFailover } from 'src/logic-functions/utils/run-with-pdl-api-key-failover';
import { type PdlEnrichResult } from 'src/types/pdl-enrich-result';
import { isDefined } from 'src/utils/is-defined';

type FetchPdlEnrichParams = {
  path: string;
  method: 'GET' | 'POST';
  body?: string;
  requestedMinLikelihood?: number;
};

export const fetchPdlEnrich = <TData>(
  params: FetchPdlEnrichParams,
): Promise<PdlEnrichResult<TData>> =>
  runWithPdlApiKeyFailover((apiKey) =>
    fetchPdlEnrichWithApiKey<TData>({ ...params, apiKey }),
  );

const fetchPdlEnrichWithApiKey = async <TData>({
  path,
  method,
  body,
  requestedMinLikelihood,
  apiKey,
}: FetchPdlEnrichParams & { apiKey: string }): Promise<{
  httpStatus: number;
  result: PdlEnrichResult<TData>;
}> => {
  let response: Response;
  try {
    response = await fetch(`${PDL_BASE_URL}${path}`, {
      method,
      headers: {
        ...(isDefined(body) ? { 'Content-Type': 'application/json' } : {}),
        'X-Api-Key': apiKey,
      },
      body,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    return {
      httpStatus: 0,
      result: {
        outcome: 'error',
        httpStatus: 0,
        message: `PDL request failed: ${message}`,
      },
    };
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    return {
      httpStatus: response.status,
      result: {
        outcome: 'error',
        httpStatus: response.status,
        message: `PDL returned a non-JSON response (HTTP ${response.status}).`,
      },
    };
  }

  const responseItem = isObject(json) ? (json as Record<string, unknown>) : {};
  const responseItemWithStatus = isNumber(responseItem.status)
    ? responseItem
    : { ...responseItem, status: response.status };

  return {
    httpStatus: response.status,
    result: parsePdlItem<TData>({
      item: responseItemWithStatus,
      requestedMinLikelihood,
    }),
  };
};
