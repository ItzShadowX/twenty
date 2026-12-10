import { isNonEmptyString } from '@sniptt/guards';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import {
  APPLICATION_UNIVERSAL_IDENTIFIER,
  REACHER_VARIABLE_NAMES,
} from 'src/constants/universal-identifiers';

export const saveReacherConnection = async ({
  apiUrl,
  apiToken,
}: {
  apiUrl: string;
  apiToken?: string;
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
    throw new Error('Could not find the Reacher application.');
  }

  const updates = [
    { key: REACHER_VARIABLE_NAMES.apiUrl, value: apiUrl },
    ...(isNonEmptyString(apiToken)
      ? [{ key: REACHER_VARIABLE_NAMES.apiToken, value: apiToken }]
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
