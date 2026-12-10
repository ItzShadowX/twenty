import { isNonEmptyString } from '@sniptt/guards';

import {
  type ConnectionHealth,
  type ObjectVerificationSummary,
  type ReacherConfig,
  type VerificationTarget,
} from 'src/types/verification.types';
import { toErrorMessage } from 'src/utils/json-response';
import { getReacherVersion } from 'src/utils/reacher-client';
import { initializeSweepCursor } from 'src/utils/sweep-cursor';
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

const failure = (message: string, status = 400): SettingsResult => ({
  success: false,
  status,
  message,
});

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

export const listObjects = async (): Promise<ObjectVerificationSummary[]> => {
  const [objects, customTargets] = await Promise.all([
    listActiveObjects(),
    getCustomTargets(),
  ]);

  return toEligibleObjects(objects)
    .map(({ object, emailFields, isBuiltIn }): ObjectVerificationSummary => {
      const target = isBuiltIn
        ? PERSON_TARGET
        : customTargets.find(
            (customTarget) =>
              customTarget.objectNameSingular === object.nameSingular,
          );

      return {
        objectNameSingular: object.nameSingular,
        labelPlural: object.labelPlural,
        emailFields,
        emailFieldName: target?.emailFieldName,
        isBuiltIn,
        isEnabled: target?.isEnabled ?? false,
        hasProvisionedFields: isBuiltIn || (target?.provisionedFieldIds.length ?? 0) > 0,
      };
    })
    .sort(
      (first, second) =>
        Number(second.isBuiltIn) - Number(first.isBuiltIn) ||
        first.labelPlural.localeCompare(second.labelPlural),
    );
};

const enableObject = async ({
  objectNameSingular,
  emailFieldName,
}: {
  objectNameSingular: string;
  emailFieldName: string;
}): Promise<SettingsResult> => {
  if (objectNameSingular === PERSON_TARGET.objectNameSingular) {
    return failure('People are always verified and need no setup.');
  }

  const object = (await listActiveObjects()).find(
    (candidate) => candidate.nameSingular === objectNameSingular,
  );

  if (object === undefined || object.isSystem) {
    return failure(`Object ${objectNameSingular} was not found.`, 404);
  }

  const hasEmailField = object.fields.some(
    (field) =>
      field.name === emailFieldName &&
      field.type === 'EMAILS' &&
      field.isActive !== false,
  );

  if (!hasEmailField) {
    return failure(`${object.labelPlural} has no email field named ${emailFieldName}.`);
  }

  try {
    const provisionedFieldIds = await provisionVerificationFields(object);
    const customTargets = await getCustomTargets();
    const target: VerificationTarget = {
      objectNameSingular: object.nameSingular,
      objectNamePlural: object.namePlural,
      objectMetadataId: object.id,
      labelPlural: object.labelPlural,
      emailFieldName,
      isBuiltIn: false,
      isEnabled: true,
      provisionedFieldIds,
    };

    await initializeSweepCursor(object.nameSingular);
    await saveCustomTargets([
      ...customTargets.filter(
        (customTarget) => customTarget.objectNameSingular !== objectNameSingular,
      ),
      target,
    ]);

    return { success: true, data: target };
  } catch (error) {
    return failure(toErrorMessage(error), 409);
  }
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

  if (target.isEnabled) {
    return failure('Turn verification off before removing its fields.');
  }

  const { removed, failed } = await removeVerificationFields(
    target.provisionedFieldIds,
  );

  await saveCustomTargets(
    failed.length === 0
      ? customTargets.filter((customTarget) => customTarget !== target)
      : customTargets.map((customTarget) =>
          customTarget === target
            ? { ...customTarget, provisionedFieldIds: failed }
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
