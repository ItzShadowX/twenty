import { isNonEmptyString } from '@sniptt/guards';

import { FIRECRAWL_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { saveApplicationVariables } from 'src/front-components/utils/save-application-variables.util';

export const saveFirecrawlConnection = async ({
  baseUrl,
  apiKey,
}: {
  baseUrl: string;
  apiKey?: string;
}): Promise<void> =>
  saveApplicationVariables([
    { key: FIRECRAWL_VARIABLE_NAMES.baseUrl, value: baseUrl },
    ...(isNonEmptyString(apiKey)
      ? [{ key: FIRECRAWL_VARIABLE_NAMES.apiKey, value: apiKey }]
      : []),
  ]);
