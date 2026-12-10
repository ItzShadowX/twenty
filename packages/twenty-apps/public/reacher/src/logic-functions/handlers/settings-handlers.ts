import { isNonEmptyString } from '@sniptt/guards';

import {
  type ConnectionHealth,
  type EligibleObject,
  type ReacherConfig,
  type VerificationTarget,
} from 'src/types/verification.types';
import { toErrorMessage } from 'src/utils/json-response';
import { getReacherVersion } from 'src/utils/reacher-client';
import {
  deleteSweepCursor,
  initializeSweepCursor,
} from 'src/utils/sweep-cursor';
import {
  getCustomTargets,
  PERSON_TARGET,
  saveCustomTargets,
} from 'src/utils/target-registry';
import {
  listActiveObjects,
  provisionVerificationFields,
  removeVerificationFields,
  toEligibleObjects,
} from 'src/utils/verification-fields-metadata';
import { clearAuthPause } from 'src/utils/verification-store';

export type SettingsRequest = {
  action?: unknown;
  objectNameSingular?: unknown;
  emailFieldName?: unknown;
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

export const listObjects = async (): Promise<EligibleObject[]> => {
  const [objects, customTargets] = await Promise.all([
    listActiveObjects(),
    getCustomTargets(),
  ]);

  return toEligibleObjects(objects).map((object) => {
    if (object.isBuiltIn) {
      return {
        ...object,
        isEnabled: true,
        emailFieldName: PERSON_TARGET.emailFieldName,
        hasProvisionedFields: true,
      };
    }

    const target = customTargets.find(
      (customTarget) =>
        customTarget.objectNameSingular === object.objectNameSingular,
    );

    return {
      ...object,
      isEnabled: target?.isEnabled ?? false,
      emailFieldName: target?.emailFieldName,
      hasProvisionedFields: (target?.provisionedFieldIds.length ?? 0) > 0,
    };
  });
};

const failure = (message: string, status = 400): SettingsResult => ({
  success: false,
  status,
  message,
});

const enableObject = async ({
  objectNameSingular,
  emailFieldName,
}: {
  objectNameSingular: string;
  emailFieldName: string;
}): Promise<SettingsResult> => {
  const objects = await listActiveObjects();
  const object = objects.find(
    (candidate) => candidate.nameSingular === objectNameSingular,
  );
  const emailField = object?.fields.find(
    (field) => field.name === emailFieldName && field.type === 'EMAILS',
  );

  if (object === undefined || object.isSystem) {
    return failure(`Object ${objectNameSingular} was not found.`, 404);
  }

  if (object.nameSingular === PERSON_TARGET.objectNameSingular) {
    return failure('People are always verified and need no setup.');
  }

  if (emailField === undefined) {
    return failure(`${object.labelPlural} has no email field named ${emailFieldName}.`);
  }

  const provisionedFieldIds = await provisionVerificationFields(object);
  const customTargets = await getCustomTargets();
  const target: VerificationTarget = {
    objectNameSingular: object.nameSingular,
    objectNamePlural: object.namePlural,
    objectMetadataId: object.id,
    labelPlural: object.labelPlural,
    emailFieldName,
    isBuiltIn: false,
    provisionedFieldIds,
    isEnabled: true,
  };

  await initializeSweepCursor(object.nameSingular);
  await saveCustomTargets([
    ...customTargets.filter(
      (customTarget) => customTarget.objectNameSingular !== objectNameSingular,
    ),
    target,
  ]);

  return { success: true, data: target };
};

const disableObject = async (
  objectNameSingular: string,
): Promise<SettingsResult> => {
  const customTargets = await getCustomTargets();

  await saveCustomTargets(
    customTargets.map((target) =>
      target.objectNameSingular === objectNameSingular
        ? { ...target, isEnabled: false }
        : target,
    ),
  );

  return { success: true, data: { objectNameSingular, isEnabled: false } };
};

const removeObjectFields = async (
  objectNameSingular: string,
): Promise<SettingsResult> => {
  const customTargets = await getCustomTargets();
  const target = customTargets.find(
    (customTarget) => customTarget.objectNameSingular === objectNameSingular,
  );

  if (target === undefined) {
    return failure(`Email verification was never turned on for ${objectNameSingular}.`, 404);
  }

  const { removed, failed } = await removeVerificationFields(
    target.provisionedFieldIds,
  );

  if (failed.length === 0) {
    await deleteSweepCursor(objectNameSingular);
  }

  await saveCustomTargets(
    failed.length === 0
      ? customTargets.filter((customTarget) => customTarget !== target)
      : customTargets.map((customTarget) =>
          customTarget === target
            ? { ...customTarget, isEnabled: false, provisionedFieldIds: failed }
            : customTarget,
        ),
  );

  return failed.length === 0
    ? { success: true, data: { removed } }
    : failure(`Removed ${removed} fields, ${failed.length} could not be removed.`, 500);
};

export const handleSettingsRequest = async ({
  request,
  config,
}: {
  request: SettingsRequest;
  config: ReacherConfig;
}): Promise<SettingsResult> => {
  const { action, objectNameSingular, emailFieldName } = request;

  switch (action) {
    case 'health':
      return { success: true, data: await checkConnection(config) };
    case 'list-objects':
      return { success: true, data: await listObjects() };
    case 'enable-object':
      return isNonEmptyString(objectNameSingular) && isNonEmptyString(emailFieldName)
        ? enableObject({ objectNameSingular, emailFieldName })
        : failure('objectNameSingular and emailFieldName are required.');
    case 'disable-object':
      return isNonEmptyString(objectNameSingular)
        ? disableObject(objectNameSingular)
        : failure('objectNameSingular is required.');
    case 'remove-fields':
      return isNonEmptyString(objectNameSingular)
        ? removeObjectFields(objectNameSingular)
        : failure('objectNameSingular is required.');
    default:
      return failure(`Unsupported action: "${String(action ?? '')}"`);
  }
};
