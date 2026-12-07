import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import {
  MessageChannelSyncStage,
  MessageChannelSyncStatus,
} from 'twenty-shared/types';
import { Repository } from 'typeorm';

import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  LINKEDIN_SEND_COOLDOWN_MAX_MS,
  LINKEDIN_SEND_COOLDOWN_MIN_MS,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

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
  ) {}

  private getDailyCountKey(connectedAccountId: string): string {
    const utcDay = new Date().toISOString().slice(0, 10);

    return `linkedin:daily-send-count:${connectedAccountId}:${utcDay}`;
  }

  private getCooldownKey(connectedAccountId: string): string {
    return `linkedin:send-cooldown:${connectedAccountId}`;
  }

  async getDailySendCount(connectedAccountId: string): Promise<number> {
    const stored = await this.cacheStorage.get<number>(
      this.getDailyCountKey(connectedAccountId),
    );

    return typeof stored === 'number' && Number.isFinite(stored) ? stored : 0;
  }

  async assertCanSendOrThrow({
    connectedAccountId,
    dailySendLimit,
  }: {
    connectedAccountId: string;
    dailySendLimit: number;
  }): Promise<void> {
    const dailyCount = await this.getDailySendCount(connectedAccountId);

    if (dailyCount >= dailySendLimit) {
      throw new LinkedInChannelException(
        `Daily LinkedIn send limit (${dailySendLimit}) reached for connected account ${connectedAccountId}`,
        LinkedInChannelExceptionCode.RATE_LIMITED,
        {
          userFriendlyMessage: msg`Daily LinkedIn message limit (${dailySendLimit}) reached for this account. Try again tomorrow or adjust the limit in channel settings.`,
        },
      );
    }

    const cooldownUntilMs = await this.cacheStorage.get<number>(
      this.getCooldownKey(connectedAccountId),
    );

    if (
      typeof cooldownUntilMs === 'number' &&
      cooldownUntilMs > Date.now()
    ) {
      const remainingSeconds = Math.ceil((cooldownUntilMs - Date.now()) / 1000);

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
  ): Promise<number> {
    const nextCount = (await this.getDailySendCount(connectedAccountId)) + 1;
    const cooldownDurationMs = Math.round(
      LINKEDIN_SEND_COOLDOWN_MIN_MS +
        random() *
          (LINKEDIN_SEND_COOLDOWN_MAX_MS - LINKEDIN_SEND_COOLDOWN_MIN_MS),
    );

    await this.cacheStorage.set(
      this.getDailyCountKey(connectedAccountId),
      nextCount,
      ONE_DAY_MS,
    );
    await this.cacheStorage.set(
      this.getCooldownKey(connectedAccountId),
      Date.now() + cooldownDurationMs,
      cooldownDurationMs,
    );

    return nextCount;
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
}
