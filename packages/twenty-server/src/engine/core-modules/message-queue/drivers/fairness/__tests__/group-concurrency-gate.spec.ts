import { Logger } from '@nestjs/common';

import { type RedisClient } from 'bullmq';
import { type Redis } from 'ioredis';
import RedisMock from 'ioredis-mock';

import { GroupConcurrencyGate } from 'src/engine/core-modules/message-queue/drivers/fairness/group-concurrency-gate';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';

const QUEUE = MessageQueue.logicFunctionQueue;
const GROUP_KEY = 'workspace:A:application:H';
const RUNNING_KEY = `bull:${QUEUE}:fair:running:${GROUP_KEY}`;

const createGate = (redis: Redis) => {
  const client = {
    runCommand: async (name: string, args: (string | number)[]) => {
      if (name === 'zrem') {
        return redis.zrem(String(args[0]), String(args[1]));
      }

      const [script, numberOfKeys, ...scriptArguments] = args;

      if (name !== 'eval') {
        throw new Error('NOSCRIPT');
      }

      return redis.eval(
        String(script),
        Number(numberOfKeys),
        ...scriptArguments,
      );
    },
  };

  return new GroupConcurrencyGate({
    getClient: async () => client as unknown as RedisClient,
    keyPrefix: 'bull',
  });
};

describe('GroupConcurrencyGate', () => {
  let redis: Redis;
  let gate: GroupConcurrencyGate;

  const acquire = (jobId: string, groupKey = GROUP_KEY) =>
    gate.acquire({ queueName: QUEUE, groupKey, jobId, maxRunning: 2 });

  beforeEach(async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    redis = new RedisMock();
    await redis.flushall();
    gate = createGate(redis);
  });

  it('lets up to maxRunning jobs of a group run at once', async () => {
    expect(await acquire('job-1')).toBe(true);
    expect(await acquire('job-2')).toBe(true);
    expect(await acquire('job-3')).toBe(false);
  });

  it('counts each group separately', async () => {
    await acquire('job-1');
    await acquire('job-2');

    expect(await acquire('job-3', 'workspace:A:application:Q')).toBe(true);
  });

  it('frees a slot when a job is released', async () => {
    await acquire('job-1');
    await acquire('job-2');
    await gate.release({
      queueName: QUEUE,
      groupKey: GROUP_KEY,
      jobId: 'job-1',
    });

    expect(await acquire('job-3')).toBe(true);
  });

  it('lets a job that already holds a slot renew it while the group is full', async () => {
    await acquire('job-1');
    await acquire('job-2');

    expect(await acquire('job-1')).toBe(true);
  });

  it('frees the slot of a job whose lease expired', async () => {
    await redis.zadd(RUNNING_KEY, 1, 'crashed-job');
    await acquire('job-1');

    expect(await acquire('job-2')).toBe(true);
    expect(await redis.zscore(RUNNING_KEY, 'crashed-job')).toBeNull();
  });

  it('runs the job when Redis fails', async () => {
    const failingGate = new GroupConcurrencyGate({
      getClient: async () => {
        throw new Error('connection lost');
      },
      keyPrefix: 'bull',
    });

    expect(
      await failingGate.acquire({
        queueName: QUEUE,
        groupKey: GROUP_KEY,
        jobId: 'job-1',
        maxRunning: 1,
      }),
    ).toBe(true);
  });
});
