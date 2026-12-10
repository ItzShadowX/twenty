import { describe, expect, it } from 'vitest';

import { toEligibleObjects } from 'src/utils/verification-fields-metadata';

const object = (
  nameSingular: string,
  fields: { name: string; type: string; isActive?: boolean }[],
  isSystem = false,
) => ({
  id: `${nameSingular}-id`,
  nameSingular,
  namePlural: `${nameSingular}s`,
  labelPlural: `${nameSingular}s`,
  isSystem,
  fields: fields.map((field) => ({ ...field, id: field.name, label: field.name })),
});

describe('toEligibleObjects', () => {
  it('lists non-system objects that have an active email field', () => {
    const eligible = toEligibleObjects([
      object('person', [{ name: 'emails', type: 'EMAILS' }]),
      object('lead', [
        { name: 'workEmail', type: 'EMAILS' },
        { name: 'oldEmail', type: 'EMAILS', isActive: false },
        { name: 'name', type: 'TEXT' },
      ]),
      object('company', [{ name: 'name', type: 'TEXT' }]),
      object('workspaceMember', [{ name: 'userEmail', type: 'EMAILS' }], true),
    ]);

    expect(
      eligible.map(({ object, isBuiltIn, emailFields }) => ({
        objectNameSingular: object.nameSingular,
        isBuiltIn,
        emailFields: emailFields.map((field) => field.name),
      })),
    ).toEqual([
      { objectNameSingular: 'person', isBuiltIn: true, emailFields: ['emails'] },
      { objectNameSingular: 'lead', isBuiltIn: false, emailFields: ['workEmail'] },
    ]);
  });
});
