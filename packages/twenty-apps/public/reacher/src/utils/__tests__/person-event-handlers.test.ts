import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as TargetRegistryModule from 'src/utils/target-registry';

vi.mock('src/utils/enqueue-verifications', () => ({
  enqueueVerifications: vi.fn(async ({ candidates }) => ({
    queued: candidates.length,
    skipped: 0,
  })),
}));

vi.mock('src/utils/target-registry', async (importOriginal) => {
  const original =
    await importOriginal<typeof TargetRegistryModule>();

  return {
    ...original,
    getPersonTarget: vi.fn().mockResolvedValue(original.PERSON_TARGET),
  };
});

vi.mock('src/utils/record-client', () => ({
  updateRecords: vi.fn().mockResolvedValue(undefined),
}));

import { REACHER_VARIABLE_NAMES } from 'src/constants/universal-identifiers';
import {
  handlePersonCreated,
  handlePersonEmailUpdated,
} from 'src/logic-functions/handlers/person-event-handlers';
import { CLEARED_VERIFICATION_PATCH } from 'src/utils/build-verification-patch';
import { enqueueVerifications } from 'src/utils/enqueue-verifications';
import { updateRecords } from 'src/utils/record-client';

type Batch = Parameters<typeof handlePersonEmailUpdated>[0];

// "a@x.com, b@x.com" is a primary address followed by additional ones.
const withEmail = (addresses: string) => {
  const [primaryEmail = '', ...additionalEmails] = addresses
    .split(',')
    .map((address) => address.trim());

  return { id: 'ignored', emails: { primaryEmail, additionalEmails } };
};

const updateBatch = (
  changes: { recordId: string; before: string; after: string }[],
) =>
  ({
    events: changes.map(({ recordId, before, after }) => ({
      recordId,
      properties: { before: withEmail(before), after: withEmail(after) },
    })),
  }) as unknown as Batch;

const queuedRecordIds = () =>
  vi
    .mocked(enqueueVerifications)
    .mock.lastCall?.[0]
    .candidates.map((candidate) => candidate.recordId);

describe('person event handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv(REACHER_VARIABLE_NAMES.verifyOnCreate, 'true');
    vi.stubEnv(REACHER_VARIABLE_NAMES.verifyOnEmailChange, 'true');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('does nothing on create while the toggle is off', async () => {
    vi.stubEnv(REACHER_VARIABLE_NAMES.verifyOnCreate, 'false');

    await expect(
      handlePersonCreated({ events: [] } as unknown as Parameters<
        typeof handlePersonCreated
      >[0]),
    ).resolves.toEqual({ queued: 0, skipped: 0 });
    expect(enqueueVerifications).not.toHaveBeenCalled();
  });

  it('queues only people whose email really changed', async () => {
    const result = await handlePersonEmailUpdated(
      updateBatch([
        { recordId: 'changed', before: 'old@acme.com', after: 'new@acme.com' },
        { recordId: 'case-only', before: 'jane@acme.com', after: 'Jane@Acme.com' },
        { recordId: 'removed', before: 'gone@acme.com', after: '' },
        {
          recordId: 'added-additional',
          before: 'jane@acme.com',
          after: 'jane@acme.com, jane@home.com',
        },
      ]),
    );

    expect(queuedRecordIds()).toEqual(['changed', 'added-additional']);
    expect(updateRecords).toHaveBeenCalledWith({
      objectNamePlural: 'people',
      recordIds: ['removed'],
      data: CLEARED_VERIFICATION_PATCH,
    });
    expect(result).toEqual({ queued: 2, skipped: 0, cleared: 1 });
  });

  it('ignores email changes while the toggle is off', async () => {
    vi.stubEnv(REACHER_VARIABLE_NAMES.verifyOnEmailChange, 'false');

    await handlePersonEmailUpdated(
      updateBatch([{ recordId: 'p1', before: 'a@acme.com', after: 'b@acme.com' }]),
    );

    expect(enqueueVerifications).not.toHaveBeenCalled();
    expect(updateRecords).not.toHaveBeenCalled();
  });
});
