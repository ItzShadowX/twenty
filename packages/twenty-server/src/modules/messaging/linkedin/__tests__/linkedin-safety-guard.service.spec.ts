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
import { LinkedInSafetyGuardService } from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';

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
});
