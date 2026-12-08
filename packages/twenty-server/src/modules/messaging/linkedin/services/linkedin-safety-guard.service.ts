import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import {
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
} from 'twenty-shared/types';
import { Repository } from 'typeorm';

import { CacheLockService } from 'src/engine/core-modules/cache-lock/cache-lock.service';
import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  LINKEDIN_DEFAULT_DAILY_CONNECTION_LIMIT,
  LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
  LINKEDIN_DEFAULT_WEEKLY_CONNECTION_LIMIT,
  LINKEDIN_SEND_COOLDOWN_MAX_MS,
  LINKEDIN_SEND_COOLDOWN_MIN_MS,
  LINKEDIN_TRANSIENT_BACKOFF_BASE_MINUTES,
  LINKEDIN_TRANSIENT_BACKOFF_MAX_MINUTES,
  LINKEDIN_WARMUP_STAGE_1_DAILY_CAP,
  LINKEDIN_WARMUP_STAGE_1_DAILY_CONN_CAP,
  LINKEDIN_WARMUP_STAGE_1_DAYS,
  LINKEDIN_WARMUP_STAGE_1_NEW_CONV_CAP,
  LINKEDIN_WARMUP_STAGE_2_DAILY_CAP,
  LINKEDIN_WARMUP_STAGE_2_DAILY_CONN_CAP,
  LINKEDIN_WARMUP_STAGE_2_DAYS,
  LINKEDIN_WARMUP_STAGE_2_NEW_CONV_CAP,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * ONE_DAY_MS;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const IN_FLIGHT_COOLDOWN_MS = 30_000;

export const getMondayAlignedEpochWeek = (nowMs: number = Date.now()): number =>
  Math.floor((nowMs + 3 * ONE_DAY_MS) / SEVEN_DAYS_MS);

const getDateBucketKey = (
  timezone?: string,
  now: Date = new Date(),
): string => {
  if (timezone && timezone !== 'UTC') {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        timeZone: timezone,
      }).formatToParts(now);
      const year = parts.find((part) => part.type === 'year')?.value;
      const month = parts.find((part) => part.type === 'month')?.value;
      const day = parts.find((part) => part.type === 'day')?.value;

      if (year && month && day) {
        return `${year}-${month}-${day}`;
      }
    } catch {
      // Fall back to UTC date bucket
    }
  }

  return now.toISOString().slice(0, 10);
};

export const computeEffectiveLinkedInConnectionLimits = ({
  dailyConnectionLimit = LINKEDIN_DEFAULT_DAILY_CONNECTION_LIMIT,
  weeklyConnectionLimit = LINKEDIN_DEFAULT_WEEKLY_CONNECTION_LIMIT,
  isWarmupEnabled,
  accountCreatedAt,
  nowMs = Date.now(),
}: {
  dailyConnectionLimit?: number;
  weeklyConnectionLimit?: number;
  isWarmupEnabled: boolean;
  accountCreatedAt?: Date | null;
  nowMs?: number;
}): {
  effectiveDailyConnectionLimit: number;
  weeklyConnectionLimit: number;
} => {
  if (!isWarmupEnabled || !accountCreatedAt) {
    return {
      effectiveDailyConnectionLimit: dailyConnectionLimit,
      weeklyConnectionLimit,
    };
  }

  const ageDays = Math.max(
    0,
    (nowMs - accountCreatedAt.getTime()) / ONE_DAY_MS,
  );

  if (ageDays < LINKEDIN_WARMUP_STAGE_1_DAYS) {
    return {
      effectiveDailyConnectionLimit: Math.min(
        dailyConnectionLimit,
        LINKEDIN_WARMUP_STAGE_1_DAILY_CONN_CAP,
      ),
      weeklyConnectionLimit,
    };
  }

  if (ageDays < LINKEDIN_WARMUP_STAGE_2_DAYS) {
    return {
      effectiveDailyConnectionLimit: Math.min(
        dailyConnectionLimit,
        LINKEDIN_WARMUP_STAGE_2_DAILY_CONN_CAP,
      ),
      weeklyConnectionLimit,
    };
  }

  return {
    effectiveDailyConnectionLimit: dailyConnectionLimit,
    weeklyConnectionLimit,
  };
};

export type LinkedInWarmupStage = 'disabled' | 'stage1' | 'stage2' | 'complete';

export const computeEffectiveLinkedInLimits = ({
  dailySendLimit,
  dailyNewConversationLimit,
  isWarmupEnabled,
  accountCreatedAt,
  nowMs = Date.now(),
}: {
  dailySendLimit: number;
  dailyNewConversationLimit: number;
  isWarmupEnabled: boolean;
  accountCreatedAt?: Date | null;
  nowMs?: number;
}): {
  effectiveDailySendLimit: number;
  effectiveDailyNewConversationLimit: number;
  warmupStage: LinkedInWarmupStage;
  warmupDayNumber: number;
} => {
  if (!isWarmupEnabled || !accountCreatedAt) {
    return {
      effectiveDailySendLimit: dailySendLimit,
      effectiveDailyNewConversationLimit: dailyNewConversationLimit,
      warmupStage: 'disabled',
      warmupDayNumber: 0,
    };
  }

  const ageDays = Math.max(
    0,
    (nowMs - accountCreatedAt.getTime()) / ONE_DAY_MS,
  );
  const warmupDayNumber = Math.floor(ageDays) + 1;

  if (ageDays < LINKEDIN_WARMUP_STAGE_1_DAYS) {
    return {
      effectiveDailySendLimit: Math.min(
        dailySendLimit,
        LINKEDIN_WARMUP_STAGE_1_DAILY_CAP,
      ),
      effectiveDailyNewConversationLimit: Math.min(
        dailyNewConversationLimit,
        LINKEDIN_WARMUP_STAGE_1_NEW_CONV_CAP,
      ),
      warmupStage: 'stage1',
      warmupDayNumber,
    };
  }

  if (ageDays < LINKEDIN_WARMUP_STAGE_2_DAYS) {
    return {
      effectiveDailySendLimit: Math.min(
        dailySendLimit,
        LINKEDIN_WARMUP_STAGE_2_DAILY_CAP,
      ),
      effectiveDailyNewConversationLimit: Math.min(
        dailyNewConversationLimit,
        LINKEDIN_WARMUP_STAGE_2_NEW_CONV_CAP,
      ),
      warmupStage: 'stage2',
      warmupDayNumber,
    };
  }

  return {
    effectiveDailySendLimit: dailySendLimit,
    effectiveDailyNewConversationLimit: dailyNewConversationLimit,
    warmupStage: 'complete',
    warmupDayNumber,
  };
};

export const isWithinLinkedInActiveHours = ({
  activeHoursEnabled,
  activeHoursStart,
  activeHoursEnd,
  timezone,
  now = new Date(),
}: {
  activeHoursEnabled: boolean;
  activeHoursStart: number;
  activeHoursEnd: number;
  timezone: string;
  now?: Date;
}): boolean => {
  if (!activeHoursEnabled || activeHoursStart === activeHoursEnd) {
    return true;
  }

  let currentHour = now.getUTCHours();

  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: timezone,
    }).format(now);
    const parsed = Number.parseInt(formatted, 10);

    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 23) {
      currentHour = parsed;
    }
  } catch {
    currentHour = now.getUTCHours();
  }

  if (activeHoursStart < activeHoursEnd) {
    return currentHour >= activeHoursStart && currentHour < activeHoursEnd;
  }

  // Handle overnight active windows (e.g. 22:00 to 06:00)
  return currentHour >= activeHoursStart || currentHour < activeHoursEnd;
};

export const computeNextActiveHoursDelayMs = ({
  activeHoursEnabled,
  activeHoursStart,
  activeHoursEnd,
  timezone,
  now = new Date(),
}: {
  activeHoursEnabled: boolean;
  activeHoursStart: number;
  activeHoursEnd: number;
  timezone: string;
  now?: Date;
}): number => {
  if (
    isWithinLinkedInActiveHours({
      activeHoursEnabled,
      activeHoursStart,
      activeHoursEnd,
      timezone,
      now,
    })
  ) {
    return 0;
  }

  // Probe forward in 15-minute increments (max 24h) to find the next active window cleanly across DST
  const stepMs = 15 * 60_000;

  for (let offsetMs = stepMs; offsetMs <= ONE_DAY_MS; offsetMs += stepMs) {
    if (
      isWithinLinkedInActiveHours({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now: new Date(now.getTime() + offsetMs),
      })
    ) {
      return offsetMs;
    }
  }

  return 60 * 60_000;
};

export const computeTransientBackoffDate = (
  nextFailureCount: number,
  nowMs: number = Date.now(),
): Date => {
  const exponent = Math.max(0, nextFailureCount - 1);
  const backoffMinutes = Math.min(
    LINKEDIN_TRANSIENT_BACKOFF_MAX_MINUTES,
    LINKEDIN_TRANSIENT_BACKOFF_BASE_MINUTES * 2 ** exponent,
  );

  return new Date(nowMs + backoffMinutes * 60_000);
};

@Injectable()
export class LinkedInSafetyGuardService {
  private readonly logger = new Logger(LinkedInSafetyGuardService.name);

  constructor(
    @InjectCacheStorage(CacheStorageNamespace.ModuleMessaging)
    private readonly cacheStorage: CacheStorageService,
    @InjectRepository(ConnectedAccountEntity)
    private readonly connectedAccountRepository: Repository<ConnectedAccountEntity>,
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    @Optional()
    private readonly cacheLockService?: CacheLockService,
  ) {}

  private async withAccountLock<T>(
    connectedAccountId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    if (!this.cacheLockService) {
      return fn();
    }

    return this.cacheLockService.withLock(
      fn,
      `linkedin:safety-guard:${connectedAccountId}`,
      { ttl: 10_000, maxRetries: 100, ms: 50 },
    );
  }

  private getDailyCountKey(
    connectedAccountId: string,
    timezone?: string,
  ): string {
    return `linkedin:daily-send-count:${connectedAccountId}:${getDateBucketKey(timezone)}`;
  }

  private getHourlyCountKey(connectedAccountId: string): string {
    const utcHour = new Date().toISOString().slice(0, 13);

    return `linkedin:hourly-send-count:${connectedAccountId}:${utcHour}`;
  }

  private getDailyNewConversationKey(
    connectedAccountId: string,
    timezone?: string,
  ): string {
    return `linkedin:daily-new-conv-count:${connectedAccountId}:${getDateBucketKey(timezone)}`;
  }

  private getCooldownKey(connectedAccountId: string): string {
    return `linkedin:send-cooldown:${connectedAccountId}`;
  }

  private getQueuedTailKey(connectedAccountId: string): string {
    return `linkedin:queued-send-tail:${connectedAccountId}`;
  }

  private getQueuedCountKey(connectedAccountId: string): string {
    return `linkedin:queued-send-count:${connectedAccountId}`;
  }

  private getQueuedNewConversationCountKey(connectedAccountId: string): string {
    return `linkedin:queued-new-conv-count:${connectedAccountId}`;
  }

  private getDailyConnectionCountKey(
    connectedAccountId: string,
    timezone?: string,
  ): string {
    return `linkedin:daily-conn-count:${connectedAccountId}:${getDateBucketKey(timezone)}`;
  }

  private getWeeklyConnectionCountKey(connectedAccountId: string): string {
    return `linkedin:weekly-conn-count:${connectedAccountId}:W${getMondayAlignedEpochWeek()}`;
  }

  private getConnectionCooldownKey(connectedAccountId: string): string {
    return `linkedin:conn-cooldown:${connectedAccountId}`;
  }

  private getQueuedConnectionTailKey(connectedAccountId: string): string {
    return `linkedin:queued-conn-tail:${connectedAccountId}`;
  }

  private getQueuedConnectionCountKey(connectedAccountId: string): string {
    return `linkedin:queued-conn-count:${connectedAccountId}`;
  }

  assertWithinActiveHoursOrThrow({
    activeHoursEnabled,
    activeHoursStart,
    activeHoursEnd,
    timezone,
    now = new Date(),
  }: {
    activeHoursEnabled: boolean;
    activeHoursStart: number;
    activeHoursEnd: number;
    timezone: string;
    now?: Date;
  }): void {
    if (
      !isWithinLinkedInActiveHours({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now,
      })
    ) {
      const retryAfterMs = computeNextActiveHoursDelayMs({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now,
      });

      throw new LinkedInChannelException(
        `LinkedIn account is outside configured active hours (${activeHoursStart}:00-${activeHoursEnd}:00 ${timezone})`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`This LinkedIn account is currently outside its configured active hours (${activeHoursStart}:00–${activeHoursEnd}:00 ${timezone}).`,
          retryAfterMs,
        },
      );
    }
  }

  async getConnectionQuotaUsage(
    connectedAccountId: string,
    timezone?: string,
  ): Promise<{
    dailyConnectionCount: number;
    weeklyConnectionCount: number;
    queuedConnectionCount: number;
  }> {
    const [dailyConnectionCount, weeklyConnectionCount, queuedConnectionCount] =
      await Promise.all([
        this.readCounter(
          this.getDailyConnectionCountKey(connectedAccountId, timezone),
        ),
        this.readCounter(this.getWeeklyConnectionCountKey(connectedAccountId)),
        this.readCounter(this.getQueuedConnectionCountKey(connectedAccountId)),
      ]);

    return {
      dailyConnectionCount,
      weeklyConnectionCount,
      queuedConnectionCount,
    };
  }

  async assertWithinConnectionLimitsOrThrow({
    connectedAccountId,
    isWarmupEnabled = true,
    accountCreatedAt,
    timezone,
    includeQueued = true,
  }: {
    connectedAccountId: string;
    isWarmupEnabled?: boolean;
    accountCreatedAt?: Date | null;
    timezone?: string;
    includeQueued?: boolean;
  }): Promise<void> {
    const { effectiveDailyConnectionLimit, weeklyConnectionLimit } =
      computeEffectiveLinkedInConnectionLimits({
        isWarmupEnabled,
        accountCreatedAt,
      });

    const {
      dailyConnectionCount,
      weeklyConnectionCount,
      queuedConnectionCount,
    } = await this.getConnectionQuotaUsage(connectedAccountId, timezone);
    const queuedOffset = includeQueued ? queuedConnectionCount : 0;

    if (dailyConnectionCount + queuedOffset >= effectiveDailyConnectionLimit) {
      throw new LinkedInChannelException(
        `Daily LinkedIn connection limit (${effectiveDailyConnectionLimit}) reached for connected account ${connectedAccountId}`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Daily LinkedIn connection request limit (${effectiveDailyConnectionLimit}/day) reached for this account. Try again tomorrow.`,
        },
      );
    }

    if (weeklyConnectionCount + queuedOffset >= weeklyConnectionLimit) {
      throw new LinkedInChannelException(
        `Weekly LinkedIn connection limit (${weeklyConnectionLimit}) reached for connected account ${connectedAccountId}`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Weekly LinkedIn connection request limit (${weeklyConnectionLimit}/week) reached to keep your account safe.`,
        },
      );
    }
  }

  async admitConnectionOrReserveSlot({
    connectedAccountId,
    isWarmupEnabled = true,
    accountCreatedAt,
    activeHoursEnabled = false,
    activeHoursStart = 8,
    activeHoursEnd = 20,
    timezone = 'UTC',
    random = Math.random,
    nowMs = Date.now(),
  }: {
    connectedAccountId: string;
    isWarmupEnabled?: boolean;
    accountCreatedAt?: Date | null;
    activeHoursEnabled?: boolean;
    activeHoursStart?: number;
    activeHoursEnd?: number;
    timezone?: string;
    random?: () => number;
    nowMs?: number;
  }): Promise<
    | { mode: 'immediate'; reservationUntilMs: number }
    | { mode: 'queued'; delayMs: number; scheduledAtMs: number }
  > {
    return this.withAccountLock(connectedAccountId, async () => {
      this.assertWithinActiveHoursOrThrow({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now: new Date(nowMs),
      });

      await this.assertWithinConnectionLimitsOrThrow({
        connectedAccountId,
        isWarmupEnabled,
        accountCreatedAt,
        timezone,
        includeQueued: true,
      });

      const delayMs = await this.getConnectionQueueDelayMs(
        connectedAccountId,
        nowMs,
      );

      if (delayMs === 0) {
        const reservationUntilMs = nowMs + IN_FLIGHT_COOLDOWN_MS;

        await this.cacheStorage.set(
          this.getConnectionCooldownKey(connectedAccountId),
          reservationUntilMs,
          IN_FLIGHT_COOLDOWN_MS,
        );

        return { mode: 'immediate', reservationUntilMs };
      }

      const slot = await this.reserveQueuedConnectionSlotUnlocked(
        connectedAccountId,
        random,
        nowMs,
      );

      return { mode: 'queued', ...slot };
    });
  }

  async releaseImmediateConnectionReservation(
    connectedAccountId: string,
    reservationUntilMs: number,
  ): Promise<void> {
    await this.withAccountLock(connectedAccountId, async () => {
      const current = await this.cacheStorage.get<number>(
        this.getConnectionCooldownKey(connectedAccountId),
      );

      if (current === reservationUntilMs) {
        await this.cacheStorage.set(
          this.getConnectionCooldownKey(connectedAccountId),
          0,
          1_000,
        );
      }
    });
  }

  async getConnectionQueueDelayMs(
    connectedAccountId: string,
    nowMs: number = Date.now(),
  ): Promise<number> {
    const [cooldownUntilMs, queuedTailUntilMs] = await Promise.all([
      this.cacheStorage.get<number>(
        this.getConnectionCooldownKey(connectedAccountId),
      ),
      this.cacheStorage.get<number>(
        this.getQueuedConnectionTailKey(connectedAccountId),
      ),
    ]);

    const blockingUntilMs = Math.max(
      typeof cooldownUntilMs === 'number' ? cooldownUntilMs : 0,
      typeof queuedTailUntilMs === 'number' ? queuedTailUntilMs : 0,
    );

    return blockingUntilMs > nowMs ? blockingUntilMs - nowMs : 0;
  }

  private async reserveQueuedConnectionSlotUnlocked(
    connectedAccountId: string,
    random: () => number = Math.random,
    nowMs: number = Date.now(),
  ): Promise<{ delayMs: number; scheduledAtMs: number }> {
    const [cooldownUntilMs, queuedTailUntilMs, currentQueuedCount] =
      await Promise.all([
        this.cacheStorage.get<number>(
          this.getConnectionCooldownKey(connectedAccountId),
        ),
        this.cacheStorage.get<number>(
          this.getQueuedConnectionTailKey(connectedAccountId),
        ),
        this.readCounter(this.getQueuedConnectionCountKey(connectedAccountId)),
      ]);

    const baseStartMs = Math.max(
      nowMs,
      typeof cooldownUntilMs === 'number' ? cooldownUntilMs : 0,
      typeof queuedTailUntilMs === 'number' ? queuedTailUntilMs : 0,
    );
    const spacingMs = Math.round(
      LINKEDIN_SEND_COOLDOWN_MIN_MS +
        random() *
          (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
    );
    const scheduledAtMs =
      baseStartMs === nowMs ? nowMs + spacingMs : baseStartMs;
    const nextTailMs = scheduledAtMs + spacingMs;
    const tailTtlMs = Math.max(TWO_HOURS_MS, nextTailMs - nowMs + 60_000);

    await Promise.all([
      this.cacheStorage.set(
        this.getQueuedConnectionTailKey(connectedAccountId),
        nextTailMs,
        tailTtlMs,
      ),
      this.cacheStorage.set(
        this.getQueuedConnectionCountKey(connectedAccountId),
        currentQueuedCount + 1,
        tailTtlMs,
      ),
    ]);

    return {
      delayMs: Math.max(1_000, scheduledAtMs - nowMs),
      scheduledAtMs,
    };
  }

  async reserveQueuedConnectionSlot(
    connectedAccountId: string,
    random: () => number = Math.random,
    nowMs: number = Date.now(),
  ): Promise<{ delayMs: number; scheduledAtMs: number }> {
    return this.withAccountLock(connectedAccountId, () =>
      this.reserveQueuedConnectionSlotUnlocked(
        connectedAccountId,
        random,
        nowMs,
      ),
    );
  }

  async rescheduleQueuedConnectionSlot(
    connectedAccountId: string,
    minDelayMs: number,
    random: () => number = Math.random,
    nowMs: number = Date.now(),
  ): Promise<{ delayMs: number; scheduledAtMs: number }> {
    return this.withAccountLock(connectedAccountId, async () => {
      const [cooldownUntilMs, queuedTailUntilMs, currentQueuedCount] =
        await Promise.all([
          this.cacheStorage.get<number>(
            this.getConnectionCooldownKey(connectedAccountId),
          ),
          this.cacheStorage.get<number>(
            this.getQueuedConnectionTailKey(connectedAccountId),
          ),
          this.readCounter(
            this.getQueuedConnectionCountKey(connectedAccountId),
          ),
        ]);

      const earliestStartMs = nowMs + Math.max(1_000, minDelayMs);
      const scheduledAtMs = Math.max(
        earliestStartMs,
        typeof cooldownUntilMs === 'number' ? cooldownUntilMs : 0,
        typeof queuedTailUntilMs === 'number' ? queuedTailUntilMs : 0,
      );
      const spacingMs = Math.round(
        LINKEDIN_SEND_COOLDOWN_MIN_MS +
          random() *
            (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
      );
      const nextTailMs = scheduledAtMs + spacingMs;
      const tailTtlMs = Math.max(
        TWO_HOURS_MS,
        nextTailMs - nowMs + TWO_HOURS_MS,
      );

      await Promise.all([
        this.cacheStorage.set(
          this.getQueuedConnectionTailKey(connectedAccountId),
          nextTailMs,
          tailTtlMs,
        ),
        this.cacheStorage.set(
          this.getQueuedConnectionCountKey(connectedAccountId),
          Math.max(1, currentQueuedCount),
          tailTtlMs,
        ),
      ]);

      return {
        delayMs: Math.max(1_000, scheduledAtMs - nowMs),
        scheduledAtMs,
      };
    });
  }

  async releaseQueuedConnectionSlot(connectedAccountId: string): Promise<void> {
    await this.withAccountLock(connectedAccountId, async () => {
      const [currentQueuedCount, queuedTailUntilMs] = await Promise.all([
        this.readCounter(this.getQueuedConnectionCountKey(connectedAccountId)),
        this.cacheStorage.get<number>(
          this.getQueuedConnectionTailKey(connectedAccountId),
        ),
      ]);
      const counterTtlMs = Math.max(
        TWO_HOURS_MS,
        typeof queuedTailUntilMs === 'number'
          ? queuedTailUntilMs - Date.now() + TWO_HOURS_MS
          : 0,
      );

      await this.cacheStorage.set(
        this.getQueuedConnectionCountKey(connectedAccountId),
        Math.max(0, currentQueuedCount - 1),
        counterTtlMs,
      );
    });
  }

  async recordSuccessfulConnection(
    connectedAccountId: string,
    random: () => number = Math.random,
    timezone?: string,
  ): Promise<number> {
    return this.withAccountLock(connectedAccountId, async () => {
      const usage = await this.getConnectionQuotaUsage(
        connectedAccountId,
        timezone,
      );
      const nextDailyCount = usage.dailyConnectionCount + 1;
      const nextWeeklyCount = usage.weeklyConnectionCount + 1;
      const cooldownDurationMs = Math.round(
        LINKEDIN_SEND_COOLDOWN_MIN_MS +
          random() *
            (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
      );

      await Promise.all([
        this.cacheStorage.set(
          this.getDailyConnectionCountKey(connectedAccountId, timezone),
          nextDailyCount,
          ONE_DAY_MS,
        ),
        this.cacheStorage.set(
          this.getWeeklyConnectionCountKey(connectedAccountId),
          nextWeeklyCount,
          SEVEN_DAYS_MS,
        ),
        this.cacheStorage.set(
          this.getConnectionCooldownKey(connectedAccountId),
          Date.now() + cooldownDurationMs,
          cooldownDurationMs,
        ),
      ]);

      return nextDailyCount;
    });
  }

  async getQueuedSendCount(connectedAccountId: string): Promise<number> {
    return this.readCounter(this.getQueuedCountKey(connectedAccountId));
  }

  async getQueuedNewConversationCount(
    connectedAccountId: string,
  ): Promise<number> {
    return this.readCounter(
      this.getQueuedNewConversationCountKey(connectedAccountId),
    );
  }

  async getSendQueueDelayMs(
    connectedAccountId: string,
    nowMs: number = Date.now(),
  ): Promise<number> {
    const [cooldownUntilMs, queuedTailUntilMs] = await Promise.all([
      this.cacheStorage.get<number>(this.getCooldownKey(connectedAccountId)),
      this.cacheStorage.get<number>(this.getQueuedTailKey(connectedAccountId)),
    ]);

    const blockingUntilMs = Math.max(
      typeof cooldownUntilMs === 'number' ? cooldownUntilMs : 0,
      typeof queuedTailUntilMs === 'number' ? queuedTailUntilMs : 0,
    );

    return blockingUntilMs > nowMs ? blockingUntilMs - nowMs : 0;
  }

  private async reserveQueuedSendSlotUnlocked(
    connectedAccountId: string,
    random: () => number = Math.random,
    nowMs: number = Date.now(),
    options?: { isNewConversation?: boolean },
  ): Promise<{ delayMs: number; scheduledAtMs: number }> {
    const [
      cooldownUntilMs,
      queuedTailUntilMs,
      currentQueuedCount,
      currentQueuedNewConvCount,
    ] = await Promise.all([
      this.cacheStorage.get<number>(this.getCooldownKey(connectedAccountId)),
      this.cacheStorage.get<number>(this.getQueuedTailKey(connectedAccountId)),
      this.getQueuedSendCount(connectedAccountId),
      this.getQueuedNewConversationCount(connectedAccountId),
    ]);

    const baseStartMs = Math.max(
      nowMs,
      typeof cooldownUntilMs === 'number' ? cooldownUntilMs : 0,
      typeof queuedTailUntilMs === 'number' ? queuedTailUntilMs : 0,
    );
    const spacingMs = Math.round(
      LINKEDIN_SEND_COOLDOWN_MIN_MS +
        random() *
          (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
    );
    const scheduledAtMs =
      baseStartMs === nowMs ? nowMs + spacingMs : baseStartMs;
    const nextTailMs = scheduledAtMs + spacingMs;
    const tailTtlMs = Math.max(TWO_HOURS_MS, nextTailMs - nowMs + 60_000);

    const writes: Promise<unknown>[] = [
      this.cacheStorage.set(
        this.getQueuedTailKey(connectedAccountId),
        nextTailMs,
        tailTtlMs,
      ),
      this.cacheStorage.set(
        this.getQueuedCountKey(connectedAccountId),
        currentQueuedCount + 1,
        tailTtlMs,
      ),
    ];

    if (options?.isNewConversation === true) {
      writes.push(
        this.cacheStorage.set(
          this.getQueuedNewConversationCountKey(connectedAccountId),
          currentQueuedNewConvCount + 1,
          tailTtlMs,
        ),
      );
    }

    await Promise.all(writes);

    return {
      delayMs: Math.max(1_000, scheduledAtMs - nowMs),
      scheduledAtMs,
    };
  }

  async reserveQueuedSendSlot(
    connectedAccountId: string,
    random: () => number = Math.random,
    nowMs: number = Date.now(),
    options?: { isNewConversation?: boolean },
  ): Promise<{ delayMs: number; scheduledAtMs: number }> {
    return this.withAccountLock(connectedAccountId, () =>
      this.reserveQueuedSendSlotUnlocked(
        connectedAccountId,
        random,
        nowMs,
        options,
      ),
    );
  }

  async rescheduleQueuedSendSlot(
    connectedAccountId: string,
    minDelayMs: number,
    random: () => number = Math.random,
    nowMs: number = Date.now(),
    options?: { isNewConversation?: boolean },
  ): Promise<{ delayMs: number; scheduledAtMs: number }> {
    return this.withAccountLock(connectedAccountId, async () => {
      const [
        cooldownUntilMs,
        queuedTailUntilMs,
        currentQueuedCount,
        currentQueuedNewConvCount,
      ] = await Promise.all([
        this.cacheStorage.get<number>(this.getCooldownKey(connectedAccountId)),
        this.cacheStorage.get<number>(
          this.getQueuedTailKey(connectedAccountId),
        ),
        this.getQueuedSendCount(connectedAccountId),
        this.getQueuedNewConversationCount(connectedAccountId),
      ]);

      const earliestStartMs = nowMs + Math.max(1_000, minDelayMs);
      const scheduledAtMs = Math.max(
        earliestStartMs,
        typeof cooldownUntilMs === 'number' ? cooldownUntilMs : 0,
        typeof queuedTailUntilMs === 'number' ? queuedTailUntilMs : 0,
      );
      const spacingMs = Math.round(
        LINKEDIN_SEND_COOLDOWN_MIN_MS +
          random() *
            (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
      );
      const nextTailMs = scheduledAtMs + spacingMs;
      const tailTtlMs = Math.max(
        TWO_HOURS_MS,
        nextTailMs - nowMs + TWO_HOURS_MS,
      );

      const writes: Promise<unknown>[] = [
        this.cacheStorage.set(
          this.getQueuedTailKey(connectedAccountId),
          nextTailMs,
          tailTtlMs,
        ),
        this.cacheStorage.set(
          this.getQueuedCountKey(connectedAccountId),
          Math.max(1, currentQueuedCount),
          tailTtlMs,
        ),
      ];

      if (options?.isNewConversation === true) {
        writes.push(
          this.cacheStorage.set(
            this.getQueuedNewConversationCountKey(connectedAccountId),
            Math.max(1, currentQueuedNewConvCount),
            tailTtlMs,
          ),
        );
      }

      await Promise.all(writes);

      return {
        delayMs: Math.max(1_000, scheduledAtMs - nowMs),
        scheduledAtMs,
      };
    });
  }

  async releaseQueuedSendSlot(
    connectedAccountId: string,
    options?: { isNewConversation?: boolean },
  ): Promise<void> {
    await this.withAccountLock(connectedAccountId, async () => {
      const [currentQueuedCount, currentQueuedNewConvCount, queuedTailUntilMs] =
        await Promise.all([
          this.getQueuedSendCount(connectedAccountId),
          this.getQueuedNewConversationCount(connectedAccountId),
          this.cacheStorage.get<number>(
            this.getQueuedTailKey(connectedAccountId),
          ),
        ]);
      const counterTtlMs = Math.max(
        TWO_HOURS_MS,
        typeof queuedTailUntilMs === 'number'
          ? queuedTailUntilMs - Date.now() + TWO_HOURS_MS
          : 0,
      );
      const writes: Promise<unknown>[] = [
        this.cacheStorage.set(
          this.getQueuedCountKey(connectedAccountId),
          Math.max(0, currentQueuedCount - 1),
          counterTtlMs,
        ),
      ];

      if (options?.isNewConversation === true) {
        writes.push(
          this.cacheStorage.set(
            this.getQueuedNewConversationCountKey(connectedAccountId),
            Math.max(0, currentQueuedNewConvCount - 1),
            counterTtlMs,
          ),
        );
      }

      await Promise.all(writes);
    });
  }

  async admitSendOrReserveSlot({
    connectedAccountId,
    dailySendLimit,
    hourlySendLimit = LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
    dailyNewConversationLimit = LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
    isWarmupEnabled = false,
    accountCreatedAt,
    isNewConversation = false,
    activeHoursEnabled = false,
    activeHoursStart = 8,
    activeHoursEnd = 20,
    timezone = 'UTC',
    random = Math.random,
    nowMs = Date.now(),
  }: {
    connectedAccountId: string;
    dailySendLimit: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    accountCreatedAt?: Date | null;
    isNewConversation?: boolean;
    activeHoursEnabled?: boolean;
    activeHoursStart?: number;
    activeHoursEnd?: number;
    timezone?: string;
    random?: () => number;
    nowMs?: number;
  }): Promise<
    | { mode: 'immediate'; reservationUntilMs: number }
    | { mode: 'queued'; delayMs: number; scheduledAtMs: number }
  > {
    return this.withAccountLock(connectedAccountId, async () => {
      this.assertWithinActiveHoursOrThrow({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now: new Date(nowMs),
      });

      await this.assertWithinHardLimitsOrThrow({
        connectedAccountId,
        dailySendLimit,
        hourlySendLimit,
        dailyNewConversationLimit,
        isWarmupEnabled,
        accountCreatedAt,
        isNewConversation,
        timezone,
        includeQueued: true,
      });

      const delayMs = await this.getSendQueueDelayMs(connectedAccountId, nowMs);

      if (delayMs === 0) {
        const reservationUntilMs = nowMs + IN_FLIGHT_COOLDOWN_MS;

        await this.cacheStorage.set(
          this.getCooldownKey(connectedAccountId),
          reservationUntilMs,
          IN_FLIGHT_COOLDOWN_MS,
        );

        return { mode: 'immediate', reservationUntilMs };
      }

      const slot = await this.reserveQueuedSendSlotUnlocked(
        connectedAccountId,
        random,
        nowMs,
        { isNewConversation },
      );

      return { mode: 'queued', ...slot };
    });
  }

  async admitImmediateSendOrThrow({
    connectedAccountId,
    dailySendLimit,
    hourlySendLimit = LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
    dailyNewConversationLimit = LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
    isWarmupEnabled = false,
    accountCreatedAt,
    isNewConversation = false,
    activeHoursEnabled = false,
    activeHoursStart = 8,
    activeHoursEnd = 20,
    timezone = 'UTC',
    nowMs = Date.now(),
  }: {
    connectedAccountId: string;
    dailySendLimit: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    accountCreatedAt?: Date | null;
    isNewConversation?: boolean;
    activeHoursEnabled?: boolean;
    activeHoursStart?: number;
    activeHoursEnd?: number;
    timezone?: string;
    nowMs?: number;
  }): Promise<{ mode: 'immediate'; reservationUntilMs: number }> {
    return this.withAccountLock(connectedAccountId, async () => {
      this.assertWithinActiveHoursOrThrow({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now: new Date(nowMs),
      });

      await this.assertCanSendOrThrow({
        connectedAccountId,
        dailySendLimit,
        hourlySendLimit,
        dailyNewConversationLimit,
        isWarmupEnabled,
        accountCreatedAt,
        isNewConversation,
        timezone,
        includeQueued: true,
        nowMs,
      });

      const reservationUntilMs = nowMs + IN_FLIGHT_COOLDOWN_MS;

      await this.cacheStorage.set(
        this.getCooldownKey(connectedAccountId),
        reservationUntilMs,
        IN_FLIGHT_COOLDOWN_MS,
      );

      return { mode: 'immediate', reservationUntilMs };
    });
  }

  async getRemainingCooldownMs(
    connectedAccountId: string,
    nowMs: number = Date.now(),
  ): Promise<number> {
    const cooldownUntilMs = await this.cacheStorage.get<number>(
      this.getCooldownKey(connectedAccountId),
    );

    return typeof cooldownUntilMs === 'number' && cooldownUntilMs > nowMs
      ? cooldownUntilMs - nowMs
      : 0;
  }

  async releaseImmediateSendReservation(
    connectedAccountId: string,
    reservationUntilMs: number,
  ): Promise<void> {
    await this.withAccountLock(connectedAccountId, async () => {
      const current = await this.cacheStorage.get<number>(
        this.getCooldownKey(connectedAccountId),
      );

      if (current === reservationUntilMs) {
        await this.cacheStorage.set(
          this.getCooldownKey(connectedAccountId),
          0,
          1_000,
        );
      }
    });
  }

  async getDailySendCount(
    connectedAccountId: string,
    timezone?: string,
  ): Promise<number> {
    return this.readCounter(
      this.getDailyCountKey(connectedAccountId, timezone),
    );
  }

  async getHourlySendCount(connectedAccountId: string): Promise<number> {
    return this.readCounter(this.getHourlyCountKey(connectedAccountId));
  }

  async getDailyNewConversationCount(
    connectedAccountId: string,
    timezone?: string,
  ): Promise<number> {
    return this.readCounter(
      this.getDailyNewConversationKey(connectedAccountId, timezone),
    );
  }

  async getQuotaUsage(
    connectedAccountId: string,
    timezone?: string,
  ): Promise<{
    dailySendCount: number;
    hourlySendCount: number;
    dailyNewConversationCount: number;
  }> {
    const [dailySendCount, hourlySendCount, dailyNewConversationCount] =
      await Promise.all([
        this.getDailySendCount(connectedAccountId, timezone),
        this.getHourlySendCount(connectedAccountId),
        this.getDailyNewConversationCount(connectedAccountId, timezone),
      ]);

    return {
      dailySendCount,
      hourlySendCount,
      dailyNewConversationCount,
    };
  }

  async assertWithinHardLimitsOrThrow({
    connectedAccountId,
    dailySendLimit,
    hourlySendLimit = LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
    dailyNewConversationLimit = LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
    isWarmupEnabled = false,
    accountCreatedAt,
    isNewConversation = false,
    timezone,
    includeQueued = true,
  }: {
    connectedAccountId: string;
    dailySendLimit: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    accountCreatedAt?: Date | null;
    isNewConversation?: boolean;
    timezone?: string;
    includeQueued?: boolean;
  }): Promise<void> {
    const { effectiveDailySendLimit, effectiveDailyNewConversationLimit } =
      computeEffectiveLinkedInLimits({
        dailySendLimit,
        dailyNewConversationLimit,
        isWarmupEnabled,
        accountCreatedAt,
      });

    const [usage, queuedSendCount, queuedNewConversationCount] =
      await Promise.all([
        this.getQuotaUsage(connectedAccountId, timezone),
        includeQueued
          ? this.getQueuedSendCount(connectedAccountId)
          : Promise.resolve(0),
        includeQueued && isNewConversation
          ? this.getQueuedNewConversationCount(connectedAccountId)
          : Promise.resolve(0),
      ]);
    const { dailySendCount, hourlySendCount, dailyNewConversationCount } =
      usage;

    if (dailySendCount + queuedSendCount >= effectiveDailySendLimit) {
      throw new LinkedInChannelException(
        `Daily LinkedIn send limit (${effectiveDailySendLimit}) reached for connected account ${connectedAccountId}`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Daily LinkedIn message limit (${effectiveDailySendLimit}) reached for this account. Try again tomorrow or adjust safety limits in channel settings.`,
        },
      );
    }

    if (hourlySendCount + queuedSendCount >= hourlySendLimit) {
      throw new LinkedInChannelException(
        `Hourly LinkedIn send limit (${hourlySendLimit}) reached for connected account ${connectedAccountId}`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Hourly LinkedIn message limit (${hourlySendLimit}/hr) reached for this account. Try again in the next hour.`,
        },
      );
    }

    if (
      isNewConversation &&
      dailyNewConversationCount + queuedNewConversationCount >=
        effectiveDailyNewConversationLimit
    ) {
      throw new LinkedInChannelException(
        `Daily LinkedIn new conversation limit (${effectiveDailyNewConversationLimit}) reached for connected account ${connectedAccountId}`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Daily limit for starting new LinkedIn conversations (${effectiveDailyNewConversationLimit}/day) reached. You can still reply to existing threads.`,
        },
      );
    }
  }

  async assertCanSendOrThrow({
    connectedAccountId,
    dailySendLimit,
    hourlySendLimit = LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
    dailyNewConversationLimit = LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
    isWarmupEnabled = false,
    accountCreatedAt,
    isNewConversation = false,
    timezone,
    includeQueued = true,
    nowMs = Date.now(),
  }: {
    connectedAccountId: string;
    dailySendLimit: number;
    hourlySendLimit?: number;
    dailyNewConversationLimit?: number;
    isWarmupEnabled?: boolean;
    accountCreatedAt?: Date | null;
    isNewConversation?: boolean;
    timezone?: string;
    includeQueued?: boolean;
    nowMs?: number;
  }): Promise<void> {
    await this.assertWithinHardLimitsOrThrow({
      connectedAccountId,
      dailySendLimit,
      hourlySendLimit,
      dailyNewConversationLimit,
      isWarmupEnabled,
      accountCreatedAt,
      isNewConversation,
      timezone,
      includeQueued,
    });

    const cooldownUntilMs = await this.cacheStorage.get<number>(
      this.getCooldownKey(connectedAccountId),
    );

    if (typeof cooldownUntilMs === 'number' && cooldownUntilMs > nowMs) {
      const remainingSeconds = Math.ceil((cooldownUntilMs - nowMs) / 1000);

      throw new LinkedInChannelException(
        `LinkedIn send cooldown active (${remainingSeconds}s remaining)`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Please wait ${remainingSeconds}s before sending the next LinkedIn message (safety cooldown).`,
        },
      );
    }
  }

  async recordSuccessfulSend(
    connectedAccountId: string,
    random: () => number = Math.random,
    options?: { isNewConversation?: boolean; timezone?: string },
  ): Promise<number> {
    return this.withAccountLock(connectedAccountId, async () => {
      const usage = await this.getQuotaUsage(
        connectedAccountId,
        options?.timezone,
      );
      const nextDailyCount = usage.dailySendCount + 1;
      const nextHourlyCount = usage.hourlySendCount + 1;
      const cooldownDurationMs = Math.round(
        LINKEDIN_SEND_COOLDOWN_MIN_MS +
          random() *
            (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
      );

      const writes: Promise<unknown>[] = [
        this.cacheStorage.set(
          this.getDailyCountKey(connectedAccountId, options?.timezone),
          nextDailyCount,
          ONE_DAY_MS,
        ),
        this.cacheStorage.set(
          this.getHourlyCountKey(connectedAccountId),
          nextHourlyCount,
          TWO_HOURS_MS,
        ),
        this.cacheStorage.set(
          this.getCooldownKey(connectedAccountId),
          Date.now() + cooldownDurationMs,
          cooldownDurationMs,
        ),
      ];

      if (options?.isNewConversation === true) {
        writes.push(
          this.cacheStorage.set(
            this.getDailyNewConversationKey(
              connectedAccountId,
              options?.timezone,
            ),
            usage.dailyNewConversationCount + 1,
            ONE_DAY_MS,
          ),
        );
      }

      await Promise.all(writes);

      return nextDailyCount;
    });
  }

  async recordTransientSyncFailure({
    workspaceId,
    messageChannelId,
    currentFailureCount,
  }: {
    workspaceId: string;
    messageChannelId: string;
    currentFailureCount: number;
  }): Promise<Date> {
    const nextFailureCount = currentFailureCount + 1;
    const retryAfter = computeTransientBackoffDate(nextFailureCount);

    await this.messageChannelRepository.update(
      { id: messageChannelId, workspaceId },
      {
        throttleFailureCount: nextFailureCount,
        throttleRetryAfter: retryAfter,
      },
    );

    return retryAfter;
  }

  async tripCircuitBreaker({
    workspaceId,
    connectedAccountId,
    messageChannelId,
    reason,
  }: {
    workspaceId: string;
    connectedAccountId: string;
    messageChannelId: string;
    reason: string;
  }): Promise<void> {
    this.logger.warn(
      `Tripping LinkedIn circuit breaker for channel ${messageChannelId} (account ${connectedAccountId}): ${reason}`,
    );

    await this.connectedAccountRepository.update(
      { id: connectedAccountId, workspaceId },
      {
        authFailedAt: new Date(),
        authFailedReason: reason,
      },
    );

    await this.messageChannelRepository.update(
      { id: messageChannelId, workspaceId },
      {
        isSyncEnabled: false,
        syncStatus: MessageChannelSyncStatus.FAILED_UNKNOWN,
        syncStage: MessageChannelSyncStage.FAILED,
      },
    );
  }

  private async readCounter(key: string): Promise<number> {
    const stored = await this.cacheStorage.get<number>(key);

    return typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
  }
}
