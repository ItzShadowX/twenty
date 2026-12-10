import { randomUUID } from 'node:crypto';

import { MetadataApiClient } from 'twenty-client-sdk/metadata';

import {
  VERIFICATION_FIELD_KEYS,
  VERIFICATION_FIELDS,
  VERIFICATION_STATUS_OPTIONS,
} from 'src/constants/verification-fields';
import { type EligibleObject } from 'src/types/verification.types';
import { PERSON_TARGET } from 'src/utils/target-registry';

type ObjectFieldMetadata = {
  id: string;
  name: string;
  label: string;
  type: string;
  isActive?: boolean | null;
};

export type ObjectMetadataSummary = {
  id: string;
  nameSingular: string;
  namePlural: string;
  labelPlural: string;
  isSystem: boolean;
  fields: ObjectFieldMetadata[];
};

export const listActiveObjects = async (): Promise<ObjectMetadataSummary[]> => {
  const client = new MetadataApiClient();
  const result = await client.query({
    objects: {
      __args: {
        filter: { isActive: { is: true } },
        paging: { first: 1000 },
      },
      edges: {
        node: {
          id: true,
          nameSingular: true,
          namePlural: true,
          labelPlural: true,
          isSystem: true,
          fieldsList: {
            id: true,
            name: true,
            label: true,
            type: true,
            isActive: true,
          },
        },
      },
    },
  });

  return result.objects.edges.map(({ node }) => ({
    id: node.id,
    nameSingular: node.nameSingular,
    namePlural: node.namePlural,
    labelPlural: node.labelPlural,
    isSystem: node.isSystem,
    fields: node.fieldsList,
  }));
};

export const toEligibleObjects = (
  objects: ObjectMetadataSummary[],
): Omit<EligibleObject, 'isEnabled' | 'emailFieldName' | 'hasProvisionedFields'>[] =>
  objects
    .filter((object) => !object.isSystem)
    .map((object) => ({
      objectNameSingular: object.nameSingular,
      objectNamePlural: object.namePlural,
      objectMetadataId: object.id,
      labelPlural: object.labelPlural,
      isBuiltIn: object.nameSingular === PERSON_TARGET.objectNameSingular,
      emailFieldNames: object.fields
        .filter((field) => field.type === 'EMAILS' && field.isActive !== false)
        .map((field) => ({ name: field.name, label: field.label })),
    }))
    .filter((object) => object.emailFieldNames.length > 0);

const buildCreateFieldInput = (
  key: (typeof VERIFICATION_FIELD_KEYS)[number],
  objectMetadataId: string,
) => {
  const definition = VERIFICATION_FIELDS[key];

  return {
    objectMetadataId,
    name: definition.name,
    label: definition.label,
    description: definition.description,
    icon: definition.icon,
    type: definition.type,
    isNullable: true,
    // The generated client types JSON scalars as objects; options is an array.
    ...(definition.type === 'SELECT'
      ? {
          options: VERIFICATION_STATUS_OPTIONS.map((option) => ({
            id: randomUUID(),
            ...option,
          })) as unknown as Record<string, unknown>,
        }
      : {}),
  };
};

// Fields created through the metadata API belong to the workspace, not to
// the app, so their ids are tracked for the uninstall hook to remove.
export const provisionVerificationFields = async (
  object: ObjectMetadataSummary,
): Promise<string[]> => {
  const client = new MetadataApiClient();
  const fieldIds: string[] = [];

  for (const key of VERIFICATION_FIELD_KEYS) {
    const definition = VERIFICATION_FIELDS[key];
    const existing = object.fields.find(
      (field) => field.name === definition.name,
    );

    if (existing !== undefined) {
      if (existing.type !== definition.type) {
        throw new Error(
          `${object.labelPlural} already has a field named "${definition.name}" of type ${existing.type}. Rename it before turning on email verification.`,
        );
      }

      if (existing.isActive === false) {
        await client.mutation({
          updateOneField: {
            __args: { input: { id: existing.id, update: { isActive: true } } },
            id: true,
          },
        });
      }

      fieldIds.push(existing.id);
      continue;
    }

    const created = await client.mutation({
      createOneField: {
        __args: {
          input: { field: buildCreateFieldInput(key, object.id) },
        },
        id: true,
      },
    });

    fieldIds.push(created.createOneField.id);
  }

  return fieldIds;
};

// Twenty only deletes inactive fields, so each one is deactivated first.
export const removeVerificationFields = async (
  fieldIds: string[],
): Promise<{ removed: number; failed: string[] }> => {
  const client = new MetadataApiClient();
  const failed: string[] = [];
  let removed = 0;

  for (const fieldId of fieldIds) {
    try {
      await client.mutation({
        updateOneField: {
          __args: { input: { id: fieldId, update: { isActive: false } } },
          id: true,
        },
      });
      await client.mutation({
        deleteOneField: { __args: { input: { id: fieldId } }, id: true },
      });
      removed += 1;
    } catch {
      failed.push(fieldId);
    }
  }

  return { removed, failed };
};
