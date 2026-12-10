import { isNonEmptyString } from '@sniptt/guards';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import {
  APPLICATION_UNIVERSAL_IDENTIFIER,
  FIRECRAWL_VARIABLE_NAMES,
} from 'src/constants/universal-identifiers';

export const saveFirecrawlConnection = async ({
  baseUrl,
  apiKey,
}: {
  baseUrl: string;
  apiKey?: string;
}): Promise<void> => {
  const client = new MetadataApiClient();
  const result = await client.query({
    findOneApplication: {
      __args: { universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER },
      id: true,
    },
  });
  const applicationId = result.findOneApplication?.id;

  if (!isNonEmptyString(applicationId)) {
    throw new Error('Could not find the Firecrawl application.');
  }

  const updates = [
    { key: FIRECRAWL_VARIABLE_NAMES.baseUrl, value: baseUrl },
    ...(isNonEmptyString(apiKey)
      ? [{ key: FIRECRAWL_VARIABLE_NAMES.apiKey, value: apiKey }]
      : []),
  ];

  for (const { key, value } of updates) {
    await client.mutation({
      updateOneApplicationVariable: {
        __args: { key, value, applicationId },
      },
    });
  }
};
