import {
  type CoalescedRunRegistry,
  runCoalesced,
} from '@/object-record/utils/runCoalesced';

const createDeferredRun = () => {
  const resolvers: (() => void)[] = [];
  const run = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        resolvers.push(resolve);
      }),
  );

  const resolveNext = async () => {
    resolvers.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  return { run, resolveNext };
};

describe('runCoalesced', () => {
  it('should run once per burst while a run is in flight', async () => {
    const registry: CoalescedRunRegistry = new Map();
    const { run, resolveNext } = createDeferredRun();

    const first = runCoalesced({ registry, key: 'people', run });
    const second = runCoalesced({ registry, key: 'people', run });
    const third = runCoalesced({ registry, key: 'people', run });

    expect(run).toHaveBeenCalledTimes(1);
    expect(third).toBe(second);

    await resolveNext();
    await first;

    expect(run).toHaveBeenCalledTimes(2);

    await resolveNext();
    await second;

    expect(run).toHaveBeenCalledTimes(2);
    expect(registry.size).toBe(0);
  });

  it('should keep keys independent', () => {
    const registry: CoalescedRunRegistry = new Map();
    const { run } = createDeferredRun();

    void runCoalesced({ registry, key: 'people', run });
    void runCoalesced({ registry, key: 'companies', run });

    expect(run).toHaveBeenCalledTimes(2);
  });

  it('should still run the follow-up when the in-flight run fails', async () => {
    const registry: CoalescedRunRegistry = new Map();
    const run = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(undefined);

    const first = runCoalesced({ registry, key: 'people', run });
    const second = runCoalesced({ registry, key: 'people', run });

    await expect(first).rejects.toThrow('network');
    await expect(second).resolves.toBeUndefined();
    expect(run).toHaveBeenCalledTimes(2);
    expect(registry.size).toBe(0);
  });
});
