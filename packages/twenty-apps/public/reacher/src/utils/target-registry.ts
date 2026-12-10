import { kv } from 'twenty-sdk/logic-function';

import { type VerificationTarget } from 'src/types/verification.types';

const TARGETS_KEY = 'targets';

export const PERSON_TARGET: VerificationTarget = {
  objectNameSingular: 'person',
  objectNamePlural: 'people',
  labelPlural: 'People',
  emailFields: [{ name: 'emails', label: 'Emails' }],
  isBuiltIn: true,
  provisionedFieldIds: [],
  isActive: true,
};

export const getEmailFieldNames = (target: VerificationTarget): string[] =>
  target.emailFields.map((field) => field.name);

const isStoredTarget = (value: unknown): value is VerificationTarget =>
  value !== null &&
  typeof value === 'object' &&
  Array.isArray((value as VerificationTarget).emailFields) &&
  Array.isArray((value as VerificationTarget).provisionedFieldIds);

export const getStoredTargets = async (): Promise<VerificationTarget[]> => {
  const stored = await kv.get<unknown[]>(TARGETS_KEY);

  return Array.isArray(stored) ? stored.filter(isStoredTarget) : [];
};

export const saveTargets = async (
  targets: VerificationTarget[],
): Promise<void> => {
  await kv.set(TARGETS_KEY, targets);
};

// People are verified even before the first sync has stored anything.
export const getActiveTargets = async (): Promise<VerificationTarget[]> => {
  const stored = await getStoredTargets();
  const person =
    stored.find((target) => target.isBuiltIn && target.isActive) ??
    PERSON_TARGET;

  return [
    person,
    ...stored.filter(
      (target) =>
        !target.isBuiltIn &&
        target.isActive &&
        target.setupError === undefined &&
        target.provisionedFieldIds.length > 0,
    ),
  ];
};

export const findActiveTarget = async (
  objectNameSingular: string,
): Promise<VerificationTarget | null> =>
  (await getActiveTargets()).find(
    (target) => target.objectNameSingular === objectNameSingular,
  ) ?? null;

export const getPersonTarget = async (): Promise<VerificationTarget> =>
  (await findActiveTarget(PERSON_TARGET.objectNameSingular)) ?? PERSON_TARGET;
