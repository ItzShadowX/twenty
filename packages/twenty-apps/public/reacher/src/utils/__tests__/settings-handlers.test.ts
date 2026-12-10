import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as TargetRegistryModule from 'src/utils/target-registry';
import type * as VerificationFieldsMetadataModule from 'src/utils/verification-fields-metadata';

import { type VerificationTarget } from 'src/types/verification.types';

let storedTargets: VerificationTarget[] = [];

vi.mock('src/utils/target-registry', async (importOriginal) => ({
  ...(await importOriginal<typeof TargetRegistryModule>()),
  getCustomTargets: vi.fn(async () => storedTargets),
  saveCustomTargets: vi.fn(async (targets: VerificationTarget[]) => {
    storedTargets = targets;
  }),
}));

vi.mock('src/utils/verification-fields-metadata', async (importOriginal) => ({
  ...(await importOriginal<typeof VerificationFieldsMetadataModule>()),
  listActiveObjects: vi.fn(),
  provisionVerificationFields: vi.fn(),
  removeVerificationFields: vi.fn(),
}));

vi.mock('src/utils/sweep-cursor', () => ({
  initializeSweepCursor: vi.fn(),
}));

import { handleSettingsRequest } from 'src/logic-functions/handlers/settings-handlers';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';
import {
  listActiveObjects,
  provisionVerificationFields,
  removeVerificationFields,
} from 'src/utils/verification-fields-metadata';

const PET_OBJECT = {
  id: 'object-pet',
  nameSingular: 'pet',
  namePlural: 'pets',
  labelPlural: 'Pets',
  isSystem: false,
  fields: [
    { id: 'f1', name: 'vetEmail', label: 'Vet email', type: 'EMAILS', isActive: true },
    { id: 'f2', name: 'ownerEmail', label: 'Owner email', type: 'EMAILS', isActive: true },
  ],
};

const COMPANY_OBJECT = {
  id: 'object-company',
  nameSingular: 'company',
  namePlural: 'companies',
  labelPlural: 'Companies',
  isSystem: false,
  fields: [{ id: 'f3', name: 'name', label: 'Name', type: 'TEXT', isActive: true }],
};

const PERSON_OBJECT = {
  id: 'object-person',
  nameSingular: 'person',
  namePlural: 'people',
  labelPlural: 'People',
  isSystem: false,
  fields: [{ id: 'f4', name: 'emails', label: 'Emails', type: 'EMAILS', isActive: true }],
};

const send = (request: Record<string, unknown>) =>
  handleSettingsRequest({ request, config: DEFAULT_REACHER_CONFIG });

describe('handleSettingsRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storedTargets = [];
    vi.mocked(listActiveObjects).mockResolvedValue([
      PET_OBJECT,
      COMPANY_OBJECT,
      PERSON_OBJECT,
    ]);
    vi.mocked(provisionVerificationFields).mockResolvedValue(['new-1', 'new-2']);
    vi.mocked(removeVerificationFields).mockResolvedValue({ removed: 2, failed: [] });
  });

  it('lists People first and only objects with an email field', async () => {
    const result = await send({ action: 'list-objects' });

    expect(result).toMatchObject({
      success: true,
      data: [
        { objectNameSingular: 'person', isBuiltIn: true, isEnabled: true },
        {
          objectNameSingular: 'pet',
          isBuiltIn: false,
          isEnabled: false,
          hasProvisionedFields: false,
        },
      ],
    });
  });

  it('adds the fields and saves the chosen email field when an object is turned on', async () => {
    const result = await send({
      action: 'enable-object',
      objectNameSingular: 'pet',
      emailFieldName: 'ownerEmail',
    });

    expect(result.success).toBe(true);
    expect(provisionVerificationFields).toHaveBeenCalledWith(PET_OBJECT);
    expect(storedTargets).toEqual([
      expect.objectContaining({
        objectNameSingular: 'pet',
        emailFieldName: 'ownerEmail',
        isEnabled: true,
        provisionedFieldIds: ['new-1', 'new-2'],
      }),
    ]);
  });

  it('refuses People and fields that are not email fields', async () => {
    expect(
      await send({ action: 'enable-object', objectNameSingular: 'person', emailFieldName: 'emails' }),
    ).toMatchObject({ success: false, status: 400 });
    expect(
      await send({ action: 'enable-object', objectNameSingular: 'company', emailFieldName: 'name' }),
    ).toMatchObject({ success: false, status: 400 });
    expect(provisionVerificationFields).not.toHaveBeenCalled();
  });

  it('reports a conflict and saves nothing when adding the fields fails', async () => {
    vi.mocked(provisionVerificationFields).mockRejectedValueOnce(
      new Error('Schema changes are still being applied'),
    );

    const result = await send({
      action: 'enable-object',
      objectNameSingular: 'pet',
      emailFieldName: 'vetEmail',
    });

    expect(result).toMatchObject({
      success: false,
      status: 409,
      message: 'Schema changes are still being applied',
    });
    expect(storedTargets).toEqual([]);
  });

  it('keeps the fields when an object is turned off and removes them only after that', async () => {
    await send({ action: 'enable-object', objectNameSingular: 'pet', emailFieldName: 'vetEmail' });

    expect(await send({ action: 'remove-fields', objectNameSingular: 'pet' })).toMatchObject({
      success: false,
      message: 'Turn verification off before removing its fields.',
    });

    await send({ action: 'disable-object', objectNameSingular: 'pet' });

    expect(removeVerificationFields).not.toHaveBeenCalled();
    expect(storedTargets[0]).toMatchObject({ isEnabled: false });

    expect(await send({ action: 'remove-fields', objectNameSingular: 'pet' })).toEqual({
      success: true,
      data: { removed: 2 },
    });
    expect(removeVerificationFields).toHaveBeenCalledWith(['new-1', 'new-2']);
    expect(storedTargets).toEqual([]);
  });

  it('keeps track of fields that could not be removed', async () => {
    storedTargets = [
      {
        objectNameSingular: 'pet',
        objectNamePlural: 'pets',
        labelPlural: 'Pets',
        emailFieldName: 'vetEmail',
        isBuiltIn: false,
        isEnabled: false,
        provisionedFieldIds: ['new-1', 'new-2'],
      },
    ];
    vi.mocked(removeVerificationFields).mockResolvedValueOnce({
      removed: 1,
      failed: ['new-2'],
    });

    expect(await send({ action: 'remove-fields', objectNameSingular: 'pet' })).toMatchObject({
      success: false,
      status: 500,
    });
    expect(storedTargets[0].provisionedFieldIds).toEqual(['new-2']);
  });
});
