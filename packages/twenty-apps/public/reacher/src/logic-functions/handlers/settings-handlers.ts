import { isNonEmptyString } from '@sniptt/guards';

import {
  type ConnectionHealth,
  type ObjectVerificationSummary,
  type ReacherConfig,
} from 'src/types/verification.types';
import { toErrorMessage } from 'src/utils/json-response';
import { getReacherVersion } from 'src/utils/reacher-client';
import { syncVerificationTargets } from 'src/utils/sync-verification-targets';
import { clearAuthPause } from 'src/utils/verification-store';

export type SettingsRequest = {
  action?: unknown;
};

export type SettingsResult =
  | { success: true; data: unknown }
  | { success: false; status: number; message: string };

export const checkConnection = async (
  config: ReacherConfig,
): Promise<ConnectionHealth> => {
  const startedAt = Date.now();
  const base = { apiUrl: config.apiUrl, hasToken: isNonEmptyString(config.apiToken) };

  try {
    const version = await getReacherVersion({ config });

    await clearAuthPause();

    return { ...base, success: true, version, latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      ...base,
      success: false,
      latencyMs: Date.now() - startedAt,
      error: toErrorMessage(error),
    };
  }
};

export const listObjects = async (): Promise<ObjectVerificationSummary[]> =>
  (await syncVerificationTargets())
    .filter((target) => target.isActive)
    .map((target) => ({
      objectNameSingular: target.objectNameSingular,
      labelPlural: target.labelPlural,
      emailFields: target.emailFields,
      isBuiltIn: target.isBuiltIn,
      setupError: target.setupError,
      isSetupPending: target.isSetupPending,
    }))
    .sort(
      (first, second) =>
        Number(second.isBuiltIn) - Number(first.isBuiltIn) ||
        first.labelPlural.localeCompare(second.labelPlural),
    );

export const handleSettingsRequest = async ({
  request,
  config,
}: {
  request: SettingsRequest;
  config: ReacherConfig;
}): Promise<SettingsResult> => {
  switch (request.action) {
    case 'health':
      return { success: true, data: await checkConnection(config) };
    case 'list-objects':
      return { success: true, data: await listObjects() };
    default:
      return {
        success: false,
        status: 400,
        message: `Unsupported action: "${String(request.action ?? '')}"`,
      };
  }
};
