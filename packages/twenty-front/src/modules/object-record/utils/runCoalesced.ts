import { isDefined } from 'twenty-shared/utils';

type CoalescedRunState = {
  inFlight: Promise<void>;
  queued?: Promise<void>;
};

export type CoalescedRunRegistry = Map<string, CoalescedRunState>;

const startRun = (
  registry: CoalescedRunRegistry,
  key: string,
  run: () => Promise<void>,
): Promise<void> => {
  const inFlight: Promise<void> = run().finally(() => {
    const state = registry.get(key);

    if (state?.inFlight === inFlight && !isDefined(state.queued)) {
      registry.delete(key);
    }
  });

  registry.set(key, { inFlight });

  return inFlight;
};

// At most one run per key is in flight; calls made meanwhile share a single follow-up run.
export const runCoalesced = ({
  registry,
  key,
  run,
}: {
  registry: CoalescedRunRegistry;
  key: string;
  run: () => Promise<void>;
}): Promise<void> => {
  const state = registry.get(key);

  if (!isDefined(state)) {
    return startRun(registry, key, run);
  }

  if (isDefined(state.queued)) {
    return state.queued;
  }

  const queued = state.inFlight
    .catch(() => undefined)
    .then(() => startRun(registry, key, run));

  state.queued = queued;

  return queued;
};
