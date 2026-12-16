import { isNonEmptyString } from '@sniptt/guards';

import { REACHER_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import { saveReacherVariables } from 'src/front-components/utils/save-reacher-variables';

export const saveReacherConnection = ({
  apiUrl,
  apiToken,
}: {
  apiUrl: string;
  apiToken?: string;
}): Promise<void> =>
  saveReacherVariables([
    { key: REACHER_VARIABLE_NAMES.apiUrl, value: apiUrl },
    ...(isNonEmptyString(apiToken)
      ? [{ key: REACHER_VARIABLE_NAMES.apiToken, value: apiToken }]
      : []),
  ]);
