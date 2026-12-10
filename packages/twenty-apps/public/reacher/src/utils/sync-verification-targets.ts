import {
  VERIFICATION_FIELD_KEYS,
  VERIFICATION_FIELDS,
} from 'src/constants/verification-fields';
import { type VerificationTarget } from 'src/types/verification.types';
import { toErrorMessage } from 'src/utils/json-response';
import { initializeSweepCursor } from 'src/utils/sweep-cursor';
import { getStoredTargets, saveTargets } from 'src/utils/target-registry';
import {
  listActiveObjects,
  type ObjectMetadataSummary,
  provisionVerificationFields,
  toEligibleObjects,
} from 'src/utils/verification-fields-metadata';

// Twenty rejects field changes while another data model change is applied;
// the next sync retries, so this is shown as pending rather than failed.
const isBusyWithOtherSchemaChange = (error: unknown): boolean =>
  /DEFERRED_WORKSPACE_MIGRATION_ACTIONS_IN_PROGRESS|deferred schema operation/i.test(
    error instanceof Error ? `${error.message} ${JSON.stringify(error)}` : String(error),
  );

const hasAllVerificationFields = (object: ObjectMetadataSummary): boolean =>
  VERIFICATION_FIELD_KEYS.every((key) =>
    object.fields.some(
      (field) =>
        field.name === VERIFICATION_FIELDS[key].name &&
        field.type === VERIFICATION_FIELDS[key].type &&
        field.isActive !== false,
    ),
  );

// Every non-system object with an email field is verified: missing
// verification fields are created here, on each sweep and settings load.
export const syncVerificationTargets = async ({
  now = Date.now(),
}: { now?: number } = {}): Promise<VerificationTarget[]> => {
  const [objects, stored] = await Promise.all([
    listActiveObjects(),
    getStoredTargets(),
  ]);
  const eligibleObjects = toEligibleObjects(objects);
  const synced: VerificationTarget[] = [];

  for (const { object, emailFields, isBuiltIn } of eligibleObjects) {
    const previous = stored.find(
      (target) => target.objectNameSingular === object.nameSingular,
    );
    const base = {
      objectNameSingular: object.nameSingular,
      objectNamePlural: object.namePlural,
      objectMetadataId: object.id,
      labelPlural: object.labelPlural,
      emailFields,
      isBuiltIn,
      isActive: true,
    };

    if (isBuiltIn) {
      synced.push({ ...base, provisionedFieldIds: [] });
      continue;
    }

    if (
      hasAllVerificationFields(object) &&
      (previous?.provisionedFieldIds.length ?? 0) > 0
    ) {
      synced.push({ ...base, provisionedFieldIds: previous?.provisionedFieldIds ?? [] });
      continue;
    }

    try {
      const provisionedFieldIds = await provisionVerificationFields(object);

      await initializeSweepCursor(object.nameSingular, now);
      synced.push({ ...base, provisionedFieldIds });
    } catch (error) {
      const isSetupPending = isBusyWithOtherSchemaChange(error);

      synced.push({
        ...base,
        provisionedFieldIds: previous?.provisionedFieldIds ?? [],
        setupError: isSetupPending
          ? 'Waiting for another data model change to finish. Retries within five minutes.'
          : toErrorMessage(error),
        isSetupPending,
      });
    }
  }

  // Objects that lost their email fields keep their ids so uninstall can clean up.
  for (const target of stored) {
    const isStillEligible = synced.some(
      (syncedTarget) =>
        syncedTarget.objectNameSingular === target.objectNameSingular,
    );

    if (!isStillEligible && target.provisionedFieldIds.length > 0) {
      synced.push({
        ...target,
        isActive: false,
        setupError: undefined,
        isSetupPending: undefined,
      });
    }
  }

  await saveTargets(synced);

  return synced;
};
