import { isNonEmptyString } from '@sniptt/guards';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import { APPLICATION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

let cachedApplicationId: string | null = null;

const getApplicationId = async (client: MetadataApiClient): Promise<string> => {
  if (isNonEmptyString(cachedApplicationId)) {
    return cachedApplicationId;
  }

  const result = await client.query({
    findOneApplication: {
      __args: { universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER },
      id: true,
    },
  });
  const applicationId = result.findOneApplication?.id;

  if (!isNonEmptyString(applicationId)) {
    throw new Error('Could not find the People Data Labs application.');
  }

  cachedApplicationId = applicationId;

  return applicationId;
};

export const saveApplicationVariables = async (
  updates: { key: string; value: string }[],
): Promise<void> => {
  const client = new MetadataApiClient();
  const applicationId = await getApplicationId(client);

  for (const { key, value } of updates) {
    await client.mutation({
      updateOneApplicationVariable: {
        __args: { key, value, applicationId },
      },
    });
  }
};
