import {
  CommunicationChannelKind,
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
  ConnectedAccountProvider,
  MessageChannelType,
} from 'twenty-shared/types';
import { type Repository } from 'typeorm';

import { computeEmailWarmupDailyCap } from 'src/engine/metadata-modules/communication-rotation-group/utils/compute-email-warmup-daily-cap.util';
import { classifyMxHostsToEspProvider } from 'src/engine/metadata-modules/communication-rotation-group/utils/detect-recipient-esp-provider.util';

import { type CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import { type RedisClientService } from 'src/engine/core-modules/redis-client/redis-client.service';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { type CommunicationRotationGroupMemberEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group-member.entity';
import { type CommunicationRotationGroupEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group.entity';
import { CommunicationRotationService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation.service';
import { type ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { type MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';

const makeEmailMember = ({
  id,
  channelId,
  accountId,
  handle,
  position,
  channelType = MessageChannelType.EMAIL_GROUP,
  provider = ConnectedAccountProvider.EMAIL_GROUP,
  isEnabled = true,
  authFailedAt = null,
  dailySendCapOverride = null,
}: {
  id: string;
  channelId: string;
  accountId: string;
  handle: string;
  position: number;
  channelType?: MessageChannelType;
  provider?: ConnectedAccountProvider;
  isEnabled?: boolean;
  authFailedAt?: Date | null;
  dailySendCapOverride?: number | null;
}): CommunicationRotationGroupMemberEntity =>
  ({
    id,
    workspaceId: 'ws-1',
    rotationGroupId: 'group-1',
    messageChannelId: channelId,
    position,
    dailySendCapOverride,
    isEnabled,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    messageChannel: {
      id: channelId,
      workspaceId: 'ws-1',
      handle,
      type: channelType,
      isSyncEnabled: true,
      throttleRetryAfter: null,
      connectedAccountId: accountId,
      connectedAccount: {
        id: accountId,
        workspaceId: 'ws-1',
        handle,
        provider,
        archivedAt: null,
        authFailedAt,
        scopes:
          provider === ConnectedAccountProvider.GOOGLE
            ? ['https://www.googleapis.com/auth/gmail.send']
            : null,
        connectionParameters:
          channelType === MessageChannelType.EMAIL_GROUP
            ? { SMTP: { host: 'smtp.example.com', port: 587 } }
            : null,
        createdAt: new Date('2025-01-01T00:00:00Z'),
      } as unknown as ConnectedAccountEntity,
    } as unknown as MessageChannelEntity,
  }) as unknown as CommunicationRotationGroupMemberEntity;

describe('CommunicationRotationService', () => {
  let service: CommunicationRotationService;
  let rotationGroupRepository: { findOne: jest.Mock };
  let redisStore: Map<string, string>;
  let redisClient: {
    get: jest.Mock;
    set: jest.Mock;
    incr: jest.Mock;
    expire: jest.Mock;
  };
  let cacheStore: Map<string, unknown>;
  let messagingCacheStorage: { get: jest.Mock };

  beforeEach(() => {
    redisStore = new Map();
    cacheStore = new Map();

    redisClient = {
      get: jest.fn(async (key: string) => redisStore.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => {
        redisStore.set(key, value);

        return 'OK';
      }),
      incr: jest.fn(async (key: string) => {
        const next = (Number.parseInt(redisStore.get(key) ?? '0', 10) || 0) + 1;

        redisStore.set(key, String(next));

        return next;
      }),
      expire: jest.fn(async () => 1),
    };

    messagingCacheStorage = {
      get: jest.fn(async (key: string) => cacheStore.get(key)),
    };

    rotationGroupRepository = {
      findOne: jest.fn(),
    };

    const redisClientService = {
      getClient: () => redisClient,
    } as unknown as RedisClientService;

    const twentyConfigService = {
      get: jest.fn(() => EmailingDomainDriver.SMTP),
    } as unknown as TwentyConfigService;

    service = new CommunicationRotationService(
      rotationGroupRepository as unknown as Repository<CommunicationRotationGroupEntity>,
      redisClientService,
      twentyConfigService,
      messagingCacheStorage as unknown as CacheStorageService,
    );
  });

  it('rotates round-robin across mixed EMAIL_GROUP and personal Gmail accounts', async () => {
    const memberA = makeEmailMember({
      id: 'm-1',
      channelId: 'ch-1',
      accountId: 'acc-1',
      handle: 'sales@company.com',
      position: 0,
      channelType: MessageChannelType.EMAIL_GROUP,
      provider: ConnectedAccountProvider.EMAIL_GROUP,
    });
    const memberB = makeEmailMember({
      id: 'm-2',
      channelId: 'ch-2',
      accountId: 'acc-2',
      handle: 'alex@company.com',
      position: 1,
      channelType: MessageChannelType.EMAIL,
      provider: ConnectedAccountProvider.GOOGLE,
    });

    rotationGroupRepository.findOne.mockResolvedValue({
      id: 'group-1',
      workspaceId: 'ws-1',
      name: 'Outbound Email',
      channelKind: CommunicationChannelKind.EMAIL,
      strategy: CommunicationRotationStrategy.ROUND_ROBIN,
      stickyPerRecipient: true,
      failoverEnabled: true,
      isActive: true,
      members: [memberA, memberB],
    });

    const first = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
    });
    const second = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
    });

    expect(first).toEqual({
      status: 'SELECTED',
      sender: {
        senderType: 'EMAIL_GROUP',
        messageChannelId: 'ch-1',
        connectedAccountId: 'acc-1',
        fromAddress: 'sales@company.com',
        displayName: null,
        senderKey: 'email_group:sales@company.com',
      },
    });
    expect(second).toEqual({
      status: 'SELECTED',
      sender: {
        senderType: 'CONNECTED_ACCOUNT',
        messageChannelId: 'ch-2',
        connectedAccountId: 'acc-2',
        fromAddress: 'alex@company.com',
        displayName: null,
        senderKey: 'connected_account:acc-2',
      },
    });
  });

  it('selects least-used-today account by capacity utilization ratio', async () => {
    const now = new Date('2026-12-09T10:00:00Z');
    const memberA = makeEmailMember({
      id: 'm-1',
      channelId: 'ch-1',
      accountId: 'acc-1',
      handle: 'a@company.com',
      position: 0,
      dailySendCapOverride: 100,
    });
    const memberB = makeEmailMember({
      id: 'm-2',
      channelId: 'ch-2',
      accountId: 'acc-2',
      handle: 'b@company.com',
      position: 1,
      dailySendCapOverride: 50,
    });

    // a@company.com is 50% used (50/100); b@company.com is 20% used (10/50)
    redisStore.set('rotation-group:daily-count:ws-1:ch-1:2026-12-09', '50');
    redisStore.set('rotation-group:daily-count:ws-1:ch-2:2026-12-09', '10');

    rotationGroupRepository.findOne.mockResolvedValue({
      id: 'group-1',
      workspaceId: 'ws-1',
      name: 'Balanced Email',
      channelKind: CommunicationChannelKind.EMAIL,
      strategy: CommunicationRotationStrategy.LEAST_USED_TODAY,
      stickyPerRecipient: false,
      failoverEnabled: true,
      isActive: true,
      members: [memberA, memberB],
    });

    const selected = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
      now,
    });

    expect(selected.status).toBe('SELECTED');

    if (selected.status === 'SELECTED') {
      expect(selected.sender.messageChannelId).toBe('ch-2');
    }
  });

  it('preserves sticky sender and fails over only when sticky account is unhealthy', async () => {
    const memberA = makeEmailMember({
      id: 'm-1',
      channelId: 'ch-1',
      accountId: 'acc-1',
      handle: 'a@company.com',
      position: 0,
      authFailedAt: new Date('2026-12-09T09:00:00Z'),
    });
    const memberB = makeEmailMember({
      id: 'm-2',
      channelId: 'ch-2',
      accountId: 'acc-2',
      handle: 'b@company.com',
      position: 1,
    });

    rotationGroupRepository.findOne.mockResolvedValue({
      id: 'group-1',
      workspaceId: 'ws-1',
      name: 'Failover Email',
      channelKind: CommunicationChannelKind.EMAIL,
      strategy: CommunicationRotationStrategy.ROUND_ROBIN,
      stickyPerRecipient: true,
      failoverEnabled: true,
      isActive: true,
      members: [memberA, memberB],
    });

    const result = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
      stickySender: {
        senderType: 'EMAIL_GROUP',
        messageChannelId: 'ch-1',
        connectedAccountId: 'acc-1',
        fromAddress: 'a@company.com',
        senderKey: 'email_group:a@company.com',
      },
    });

    expect(result.status).toBe('SELECTED');

    if (result.status === 'SELECTED') {
      expect(result.sender.messageChannelId).toBe('ch-2');
    }
  });

  it('defers when all accounts have reached their daily cap', async () => {
    const now = new Date('2026-12-09T10:00:00Z');
    const memberA = makeEmailMember({
      id: 'm-1',
      channelId: 'ch-1',
      accountId: 'acc-1',
      handle: 'a@company.com',
      position: 0,
      dailySendCapOverride: 10,
    });

    redisStore.set('rotation-group:daily-count:ws-1:ch-1:2026-12-09', '10');

    rotationGroupRepository.findOne.mockResolvedValue({
      id: 'group-1',
      workspaceId: 'ws-1',
      name: 'Capped Email',
      channelKind: CommunicationChannelKind.EMAIL,
      strategy: CommunicationRotationStrategy.ROUND_ROBIN,
      stickyPerRecipient: true,
      failoverEnabled: true,
      isActive: true,
      members: [memberA],
    });

    const result = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
      now,
    });

    expect(result.status).toBe('DEFER');
  });

  it('pins sender by company domain when stickyScope is COMPANY_DOMAIN', async () => {
    const memberA = makeEmailMember({
      id: 'm-1',
      channelId: 'ch-1',
      accountId: 'acc-1',
      handle: 'a@company.com',
      position: 0,
    });
    const memberB = makeEmailMember({
      id: 'm-2',
      channelId: 'ch-2',
      accountId: 'acc-2',
      handle: 'b@company.com',
      position: 1,
    });

    rotationGroupRepository.findOne.mockResolvedValue({
      id: 'group-1',
      workspaceId: 'ws-1',
      name: 'Domain Sticky Email',
      channelKind: CommunicationChannelKind.EMAIL,
      strategy: CommunicationRotationStrategy.ROUND_ROBIN,
      stickyPerRecipient: true,
      stickyScope: CommunicationRotationStickyScope.COMPANY_DOMAIN,
      espMatchingEnabled: false,
      failoverEnabled: true,
      isActive: true,
      members: [memberA, memberB],
    });

    const first = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
      recipientEmail: 'alice@acme.com',
    });
    const second = await service.selectSender({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      expectedChannelKind: CommunicationChannelKind.EMAIL,
      actionKind: 'EMAIL',
      recipientEmail: 'bob@acme.com',
    });

    expect(first.status).toBe('SELECTED');
    expect(second.status).toBe('SELECTED');

    if (first.status === 'SELECTED' && second.status === 'SELECTED') {
      expect(second.sender.messageChannelId).toBe(
        first.sender.messageChannelId,
      );
    }
  });

  it('computes progressive email warm-up ramp caps and classifies ESP MX hosts', () => {
    const start = new Date('2026-12-01T00:00:00Z');
    const day0 = computeEmailWarmupDailyCap({
      warmupEnabled: true,
      warmupStartCap: 10,
      warmupIncrement: 5,
      warmupIntervalDays: 2,
      warmupStartedAt: start,
      dailySendCapOverride: 50,
      now: start,
    });
    const day5 = computeEmailWarmupDailyCap({
      warmupEnabled: true,
      warmupStartCap: 10,
      warmupIncrement: 5,
      warmupIntervalDays: 2,
      warmupStartedAt: start,
      dailySendCapOverride: 50,
      now: new Date('2026-12-06T00:00:00Z'),
    });

    expect(day0).toEqual({ effectiveDailyCap: 10, isWarmingUp: true });
    expect(day5).toEqual({ effectiveDailyCap: 20, isWarmingUp: true });
    expect(classifyMxHostsToEspProvider(['aspmx.l.google.com'])).toBe('google');
    expect(
      classifyMxHostsToEspProvider(['acme-com.mail.protection.outlook.com']),
    ).toBe('microsoft');
    expect(classifyMxHostsToEspProvider(['mail.custom.org'])).toBe('other');
  });

  it('simulates next picks without mutating Redis counters', async () => {
    const memberA = makeEmailMember({
      id: 'm-1',
      channelId: 'ch-1',
      accountId: 'acc-1',
      handle: 'a@company.com',
      position: 0,
    });
    const memberB = makeEmailMember({
      id: 'm-2',
      channelId: 'ch-2',
      accountId: 'acc-2',
      handle: 'b@company.com',
      position: 1,
      isEnabled: false,
    });

    rotationGroupRepository.findOne.mockResolvedValue({
      id: 'group-1',
      workspaceId: 'ws-1',
      name: 'Sim Group',
      channelKind: CommunicationChannelKind.EMAIL,
      strategy: CommunicationRotationStrategy.ROUND_ROBIN,
      stickyPerRecipient: true,
      stickyScope: CommunicationRotationStickyScope.RECIPIENT,
      espMatchingEnabled: false,
      failoverEnabled: true,
      isActive: true,
      members: [memberA, memberB],
    });

    const sim = await service.simulateNextPicks({
      workspaceId: 'ws-1',
      rotationGroupId: 'group-1',
      count: 3,
    });

    expect(sim.nextPicks).toHaveLength(3);
    expect(sim.skippedMembers).toEqual([
      {
        messageChannelId: 'ch-2',
        handle: 'b@company.com',
        reason: 'DISABLED',
        retryAt: null,
      },
    ]);
    expect(redisClient.incr).not.toHaveBeenCalled();
  });
});
