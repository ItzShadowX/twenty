import { kv } from 'twenty-sdk/logic-function';

import { type VerificationTarget } from 'src/types/verification.types';

const CUSTOM_TARGETS_KEY = 'custom-targets';

// People get their fields from the app's own field definitions.
export const PERSON_TARGET: VerificationTarget = {
  objectNameSingular: 'person',
  objectNamePlural: 'people',
  labelPlural: 'People',
  emailFieldName: 'emails',
  isBuiltIn: true,
  isEnabled: true,
  provisionedFieldIds: [],
};

export const getEmailFieldNames = (target: VerificationTarget): string[] => [
  target.emailFieldName,
];

const isStoredTarget = (value: unknown): value is VerificationTarget =>
  value !== null &&
  typeof value === 'object' &&
  typeof (value as VerificationTarget).emailFieldName === 'string' &&
  Array.isArray((value as VerificationTarget).provisionedFieldIds);

export const getCustomTargets = async (): Promise<VerificationTarget[]> => {
  const stored = await kv.get<unknown[]>(CUSTOM_TARGETS_KEY);

  return Array.isArray(stored)
    ? stored
        .filter(isStoredTarget)
        .map((target) => ({ ...target, isBuiltIn: false }))
    : [];
};

export const saveCustomTargets = async (
  targets: VerificationTarget[],
): Promise<void> => {
  await kv.set(
    CUSTOM_TARGETS_KEY,
    targets.filter((target) => !target.isBuiltIn),
  );
};

export const getEnabledTargets = async (): Promise<VerificationTarget[]> => [
  PERSON_TARGET,
  ...(await getCustomTargets()).filter((target) => target.isEnabled),
];

export const findEnabledTarget = async (
  objectNameSingular: string,
): Promise<VerificationTarget | null> =>
  (await getEnabledTargets()).find(
    (target) => target.objectNameSingular === objectNameSingular,
  ) ?? null;
