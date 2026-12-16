import { isNonEmptyString } from '@sniptt/guards';

import { type QueueJobScope } from 'src/engine/core-modules/message-queue/drivers/interfaces/job-options.interface';
import { buildApplicationGroupKey } from 'src/engine/core-modules/message-queue/utils/build-application-group-key.util';
import { buildWorkspaceGroupKey } from 'src/engine/core-modules/message-queue/utils/build-workspace-group-key.util';

export const buildApplicationConcurrencyGroupKey = (
  scope: QueueJobScope,
): string | undefined =>
  isNonEmptyString(scope.workspaceId) &&
  isNonEmptyString(scope.applicationUniversalIdentifier)
    ? `${buildWorkspaceGroupKey(scope.workspaceId)}:${buildApplicationGroupKey(scope.applicationUniversalIdentifier)}`
    : undefined;
