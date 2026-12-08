import {
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
} from 'twenty-shared/types';
import { type Repository } from 'typeorm';

import { type CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { type ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { type MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import {
  computeEffectiveLinkedInConnectionLimits,
  computeEffectiveLinkedInLimits,
  computeNextActiveHoursDelayMs,
  computeTransientBackoffDate,
  getMondayAlignedEpochWeek,
  isWithinLinkedInActiveHours,
  LinkedInSafetyGuardService,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';

describe('LinkedInSafetyGuardService', () => {
  let cacheStore: Map<string, unknown>;
  let cacheStorage: jest.Mocked<Pick<CacheStorageService, 'get' | 'set'>>;
  let connectedAccountRepository: jest.Mocked<
    Pick<Repository<ConnectedAccountEntity>, 'update'>
  >;
  let messageChannelRepository: jest.Mocked<
    Pick<Repository<MessageChannelEntity>, 'update'>
  >;
  let service: LinkedInSafetyGuardService;

  beforeEach(() => {
    cacheStore = new Map();
    cacheStorage = {
      get: jest.fn(async (key: string) => cacheStore.get(key) as never),
      set: jest.fn(async (key: string, value: unknown) => {
        cacheStore.set(key, value);
      }),
    };
    connectedAccountRepository = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    messageChannelRepository = {
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    service = new LinkedInSafetyGuardService(
      cacheStorage as unknown as CacheStorageService,
      connectedAccountRepository as unknown as Repository<ConnectedAccountEntity>,
      messageChannelRepository as unknown as Repository<MessageChannelEntity>,
    );
  });

  it('allows sending when under daily cap and outside cooldown', async () => {
    await expect(
      service.assertCanSendOrThrow({
        connectedAccountId: 'acc-1',
        dailySendLimit: 25,
      }),
    ).resolves.toBeUndefined();
  });

  it('blocks sending during randomized post-send cooldown', async () => {
    const count = await service.recordSuccessfulSend('acc-1', () => 0.5);

    expect(count).toBe(1);

    await expect(
      service.assertCanSendOrThrow({
        connectedAccountId: 'acc-1',
        dailySendLimit: 25,
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
    });
  });

  it('blocks sending once daily cap is reached', async () => {
    await service.recordSuccessfulSend('acc-2', () => 0);
    // Clear cooldown key to isolate daily cap check
    cacheStore.delete('linkedin:send-cooldown:acc-2');

    await expect(
      service.assertCanSendOrThrow({
        connectedAccountId: 'acc-2',
        dailySendLimit: 1,
      }),
    ).rejects.toThrow(LinkedInChannelException);
  });

  it('trips circuit breaker by marking authFailedAt and pausing channel sync', async () => {
    await service.tripCircuitBreaker({
      workspaceId: 'ws-1',
      connectedAccountId: 'acc-1',
      messageChannelId: 'ch-1',
      reason: 'HTTP 999 checkpoint detected',
    });

    expect(connectedAccountRepository.update).toHaveBeenCalledWith(
      { id: 'acc-1', workspaceId: 'ws-1' },
      expect.objectContaining({
        authFailedReason: 'HTTP 999 checkpoint detected',
        authFailedAt: expect.any(Date),
      }),
    );
    expect(messageChannelRepository.update).toHaveBeenCalledWith(
      { id: 'ch-1', workspaceId: 'ws-1' },
      {
        isSyncEnabled: false,
        syncStatus: MessageChannelSyncStatus.FAILED_UNKNOWN,
        syncStage: MessageChannelSyncStage.FAILED,
      },
    );
  });

  it('enforces hourly send cap even when under daily cap', async () => {
    await service.recordSuccessfulSend('acc-3', () => 0);
    cacheStore.delete('linkedin:send-cooldown:acc-3');

    await expect(
      service.assertCanSendOrThrow({
        connectedAccountId: 'acc-3',
        dailySendLimit: 25,
        hourlySendLimit: 1,
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
    });
  });

  it('blocks new conversations once daily new-conversation cap is hit while still allowing replies', async () => {
    await service.recordSuccessfulSend('acc-4', () => 0, {
      isNewConversation: true,
    });
    cacheStore.delete('linkedin:send-cooldown:acc-4');

    await expect(
      service.assertCanSendOrThrow({
        connectedAccountId: 'acc-4',
        dailySendLimit: 25,
        hourlySendLimit: 10,
        dailyNewConversationLimit: 1,
        isNewConversation: true,
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
    });

    await expect(
      service.assertCanSendOrThrow({
        connectedAccountId: 'acc-4',
        dailySendLimit: 25,
        hourlySendLimit: 10,
        dailyNewConversationLimit: 1,
        isNewConversation: false,
      }),
    ).resolves.toBeUndefined();
  });

  it('computes graduated warm-up caps based on connected account age', () => {
    const nowMs = Date.UTC(2026, 5, 10, 12, 0, 0);
    const oneDayAgo = new Date(nowMs - 1 * 24 * 60 * 60 * 1000);
    const fiveDaysAgo = new Date(nowMs - 5 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(nowMs - 10 * 24 * 60 * 60 * 1000);

    expect(
      computeEffectiveLinkedInLimits({
        dailySendLimit: 25,
        dailyNewConversationLimit: 10,
        isWarmupEnabled: true,
        accountCreatedAt: oneDayAgo,
        nowMs,
      }),
    ).toEqual({
      effectiveDailySendLimit: 8,
      effectiveDailyNewConversationLimit: 4,
      warmupStage: 'stage1',
      warmupDayNumber: 2,
    });

    expect(
      computeEffectiveLinkedInLimits({
        dailySendLimit: 25,
        dailyNewConversationLimit: 10,
        isWarmupEnabled: true,
        accountCreatedAt: fiveDaysAgo,
        nowMs,
      }),
    ).toEqual({
      effectiveDailySendLimit: 15,
      effectiveDailyNewConversationLimit: 7,
      warmupStage: 'stage2',
      warmupDayNumber: 6,
    });

    expect(
      computeEffectiveLinkedInLimits({
        dailySendLimit: 25,
        dailyNewConversationLimit: 10,
        isWarmupEnabled: true,
        accountCreatedAt: tenDaysAgo,
        nowMs,
      }),
    ).toEqual({
      effectiveDailySendLimit: 25,
      effectiveDailyNewConversationLimit: 10,
      warmupStage: 'complete',
      warmupDayNumber: 11,
    });
  });

  it('evaluates active hours windows in the configured timezone', () => {
    const noonUtc = new Date('2026-06-10T12:00:00Z');
    const threeAmUtc = new Date('2026-06-10T03:00:00Z');

    expect(
      isWithinLinkedInActiveHours({
        activeHoursEnabled: true,
        activeHoursStart: 8,
        activeHoursEnd: 20,
        timezone: 'UTC',
        now: noonUtc,
      }),
    ).toBe(true);

    expect(
      isWithinLinkedInActiveHours({
        activeHoursEnabled: true,
        activeHoursStart: 8,
        activeHoursEnd: 20,
        timezone: 'UTC',
        now: threeAmUtc,
      }),
    ).toBe(false);

    expect(
      isWithinLinkedInActiveHours({
        activeHoursEnabled: false,
        activeHoursStart: 8,
        activeHoursEnd: 20,
        timezone: 'UTC',
        now: threeAmUtc,
      }),
    ).toBe(true);
  });

  it('applies capped exponential backoff on transient sync failures', async () => {
    const baseMs = 1_700_000_000_000;

    expect(computeTransientBackoffDate(1, baseMs).getTime() - baseMs).toBe(
      5 * 60_000,
    );
    expect(computeTransientBackoffDate(2, baseMs).getTime() - baseMs).toBe(
      10 * 60_000,
    );
    expect(computeTransientBackoffDate(10, baseMs).getTime() - baseMs).toBe(
      120 * 60_000,
    );

    await service.recordTransientSyncFailure({
      workspaceId: 'ws-1',
      messageChannelId: 'ch-1',
      currentFailureCount: 1,
    });

    expect(messageChannelRepository.update).toHaveBeenCalledWith(
      { id: 'ch-1', workspaceId: 'ws-1' },
      expect.objectContaining({
        throttleFailureCount: 2,
        throttleRetryAfter: expect.any(Date),
      }),
    );
  });

  it('reserves spaced send queue slots and tracks queued count', async () => {
    const nowMs = 1_700_000_000_000;

    expect(await service.getSendQueueDelayMs('acc-queue', nowMs)).toBe(0);

    const firstSlot = await service.reserveQueuedSendSlot(
      'acc-queue',
      () => 0,
      nowMs,
    );

    expect(firstSlot.delayMs).toBe(60_000);
    expect(await service.getQueuedSendCount('acc-queue')).toBe(1);

    const secondSlot = await service.reserveQueuedSendSlot(
      'acc-queue',
      () => 0,
      nowMs,
    );

    expect(secondSlot.delayMs).toBe(120_000);
    expect(await service.getQueuedSendCount('acc-queue')).toBe(2);

    await service.releaseQueuedSendSlot('acc-queue');
    expect(await service.getQueuedSendCount('acc-queue')).toBe(1);
  });

  it('enforces daily/weekly connection quotas, warm-up caps, and connection queue slots', async () => {
    const nowMs = Date.UTC(2026, 5, 10, 12, 0, 0);
    const oneDayAgo = new Date(nowMs - 1 * 24 * 60 * 60 * 1000);
    const fiveDaysAgo = new Date(nowMs - 5 * 24 * 60 * 60 * 1000);
    const tenDaysAgo = new Date(nowMs - 10 * 24 * 60 * 60 * 1000);

    expect(
      computeEffectiveLinkedInConnectionLimits({
        dailyConnectionLimit: 15,
        weeklyConnectionLimit: 80,
        isWarmupEnabled: true,
        accountCreatedAt: oneDayAgo,
        nowMs,
      }),
    ).toEqual({
      effectiveDailyConnectionLimit: 5,
      weeklyConnectionLimit: 80,
    });

    expect(
      computeEffectiveLinkedInConnectionLimits({
        dailyConnectionLimit: 15,
        weeklyConnectionLimit: 80,
        isWarmupEnabled: true,
        accountCreatedAt: fiveDaysAgo,
        nowMs,
      }),
    ).toEqual({
      effectiveDailyConnectionLimit: 10,
      weeklyConnectionLimit: 80,
    });

    expect(
      computeEffectiveLinkedInConnectionLimits({
        dailyConnectionLimit: 15,
        weeklyConnectionLimit: 80,
        isWarmupEnabled: true,
        accountCreatedAt: tenDaysAgo,
        nowMs,
      }),
    ).toEqual({
      effectiveDailyConnectionLimit: 15,
      weeklyConnectionLimit: 80,
    });

    for (let i = 0; i < 5; i++) {
      await service.recordSuccessfulConnection('acc-conn');
    }

    await expect(
      service.assertWithinConnectionLimitsOrThrow({
        connectedAccountId: 'acc-conn',
        isWarmupEnabled: true,
        accountCreatedAt: new Date(),
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
    });

    const slot = await service.reserveQueuedConnectionSlot(
      'acc-conn-q',
      () => 0,
      nowMs,
    );

    expect(slot.delayMs).toBe(60_000);
    expect(
      (await service.getConnectionQuotaUsage('acc-conn-q'))
        .queuedConnectionCount,
    ).toBe(1);

    await service.releaseQueuedConnectionSlot('acc-conn-q');
    expect(
      (await service.getConnectionQuotaUsage('acc-conn-q'))
        .queuedConnectionCount,
    ).toBe(0);
  });

  it('counts queued sends in admission, enforces active hours, and keeps Monday-aligned weeks across year boundary', async () => {
    const dec31 = Date.UTC(2025, 11, 31, 12, 0, 0);
    const jan1 = Date.UTC(2026, 0, 1, 12, 0, 0);

    expect(getMondayAlignedEpochWeek(dec31)).toBe(
      getMondayAlignedEpochWeek(jan1),
    );

    // Reserve a queued send slot, then verify admission counts it against a limit of 1
    await service.reserveQueuedSendSlot('acc-queued-cap', () => 0, Date.now(), {
      isNewConversation: true,
    });

    await expect(
      service.assertWithinHardLimitsOrThrow({
        connectedAccountId: 'acc-queued-cap',
        dailySendLimit: 1,
        hourlySendLimit: 10,
        dailyNewConversationLimit: 10,
        isNewConversation: true,
        includeQueued: true,
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
    });

    // Already-queued job waking up passes includeQueued: false
    await expect(
      service.assertWithinHardLimitsOrThrow({
        connectedAccountId: 'acc-queued-cap',
        dailySendLimit: 1,
        hourlySendLimit: 10,
        dailyNewConversationLimit: 10,
        isNewConversation: true,
        includeQueued: false,
      }),
    ).resolves.toBeUndefined();

    // Active hours check rejects outside configured window
    expect(() =>
      service.assertWithinActiveHoursOrThrow({
        activeHoursEnabled: true,
        activeHoursStart: 9,
        activeHoursEnd: 17,
        timezone: 'UTC',
        now: new Date('2026-06-10T03:00:00Z'),
      }),
    ).toThrow(/outside configured active hours/);
  });

  it('computes delay to next active hours window and reserves immediate sends atomically', async () => {
    const delayMs = computeNextActiveHoursDelayMs({
      activeHoursEnabled: true,
      activeHoursStart: 9,
      activeHoursEnd: 17,
      timezone: 'UTC',
      now: new Date('2026-06-10T07:00:00Z'),
    });

    expect(delayMs).toBe(2 * 60 * 60 * 1000);

    const nowMs = Date.now();
    const reservation = await service.admitImmediateSendOrThrow({
      connectedAccountId: 'acc-immediate',
      dailySendLimit: 10,
      nowMs,
    });

    expect(reservation.mode).toBe('immediate');
    expect(reservation.reservationUntilMs).toBeGreaterThan(nowMs);

    await expect(
      service.admitImmediateSendOrThrow({
        connectedAccountId: 'acc-immediate',
        dailySendLimit: 10,
        nowMs: nowMs + 1_000,
      }),
    ).rejects.toMatchObject({
      code: LinkedInChannelExceptionCode.RATE_LIMITED,
    });

    await service.releaseImmediateSendReservation(
      'acc-immediate',
      reservation.reservationUntilMs,
    );
    await expect(
      service.admitImmediateSendOrThrow({
        connectedAccountId: 'acc-immediate',
        dailySendLimit: 10,
        nowMs: nowMs + 2_000,
      }),
    ).resolves.toMatchObject({ mode: 'immediate' });
  });

  it('staggers overnight rescheduled send slots and attaches retryAfterMs on active-hours errors', async () => {
    const nowMs = Date.UTC(2026, 5, 10, 2, 0, 0);
    const sixHoursMs = 6 * 60 * 60 * 1000;

    await service.reserveQueuedSendSlot('acc-overnight', () => 0, nowMs);
    await service.reserveQueuedSendSlot('acc-overnight', () => 0, nowMs);
    expect(await service.getQueuedSendCount('acc-overnight')).toBe(2);

    const firstRescheduled = await service.rescheduleQueuedSendSlot(
      'acc-overnight',
      sixHoursMs,
      () => 0,
      nowMs,
    );
    const secondRescheduled = await service.rescheduleQueuedSendSlot(
      'acc-overnight',
      sixHoursMs,
      () => 0,
      nowMs,
    );

    expect(firstRescheduled.delayMs).toBe(sixHoursMs);
    expect(secondRescheduled.delayMs).toBe(sixHoursMs + 60_000);
    expect(await service.getQueuedSendCount('acc-overnight')).toBe(2);

    try {
      service.assertWithinActiveHoursOrThrow({
        activeHoursEnabled: true,
        activeHoursStart: 8,
        activeHoursEnd: 20,
        timezone: 'UTC',
        now: new Date(nowMs),
      });
      fail('Expected active-hours check to throw');
    } catch (error) {
      expect(error).toMatchObject({
        code: LinkedInChannelExceptionCode.RATE_LIMITED,
        retryAfterMs: sixHoursMs,
      });
    }
  });
});
