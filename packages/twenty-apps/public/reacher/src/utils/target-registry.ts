import { kv } from 'twenty-sdk/logic-function';

import { type VerificationTarget } from 'src/types/verification.types';

const TARGETS_KEY = 'targets';

export const PERSON_TARGET: VerificationTarget = {
  objectNameSingular: 'person',
  objectNamePlural: 'people',
  labelPlural: 'People',
  emailFieldName: 'emails',
  isBuiltIn: true,
  provisionedFieldIds: [],
  isEnabled: true,
};

export const getCustomTargets = async (): Promise<VerificationTarget[]> => {
  const stored = await kv.get<VerificationTarget[]>(TARGETS_KEY);

  return Array.isArray(stored)
    ? stored.map((target) => ({ ...target, isBuiltIn: false }))
    : [];
};

export const saveCustomTargets = async (
  targets: VerificationTarget[],
): Promise<void> => {
  await kv.set(
    TARGETS_KEY,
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
