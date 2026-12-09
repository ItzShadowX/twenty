import { promises as dnsPromises } from 'dns';

import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import {
  CommunicationChannelKind,
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
  ConnectedAccountProvider,
  EmailOperation,
  MessageChannelType,
} from 'twenty-shared/types';
import {
  canConnectedAccountPerformEmailOperation,
  getDomainFromEmail,
  isDefined,
  isPlainObject,
} from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import { RedisClientService } from 'src/engine/core-modules/redis-client/redis-client.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { CommunicationRotationGroupMemberEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group-member.entity';
import { CommunicationRotationGroupEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group.entity';
import {
  type RotationActionKind,
  type RotationMemberEligibility,
  type RotationSelectionResult,
  type SelectedRotationSender,
} from 'src/engine/metadata-modules/communication-rotation-group/types/rotation-selection.type';
import { computeEmailWarmupDailyCap } from 'src/engine/metadata-modules/communication-rotation-group/utils/compute-email-warmup-daily-cap.util';
import {
  classifyMxHostsToEspProvider,
  type EspProviderHint,
} from 'src/engine/metadata-modules/communication-rotation-group/utils/detect-recipient-esp-provider.util';
import {
  buildResolvedSenderFromChannel,
  isChannelCompatibleWithKind,
} from 'src/engine/metadata-modules/communication-rotation-group/utils/rotation-channel-compatibility.util';
import {
  LINKEDIN_DEFAULT_ACTIVE_HOURS_END,
  LINKEDIN_DEFAULT_ACTIVE_HOURS_START,
  LINKEDIN_DEFAULT_DAILY_CONNECTION_LIMIT,
  LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_DEFAULT_DAILY_SEND_LIMIT,
  LINKEDIN_DEFAULT_TIMEZONE,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import {
  computeEffectiveLinkedInConnectionLimits,
  computeEffectiveLinkedInLimits,
  computeNextActiveHoursDelayMs,
  isWithinLinkedInActiveHours,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';

const ONE_DAY_SECONDS = 24 * 60 * 60;
const TWO_DAYS_SECONDS = 2 * ONE_DAY_SECONDS;
const THIRTY_DAYS_SECONDS = 30 * ONE_DAY_SECONDS;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const getDateBucketKey = (timezone = 'UTC', now: Date = new Date()): string => {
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

const computeNextUtcMidnight = (now: Date): Date =>
  new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    ),
  );

type EvaluatedMember = {
  member: CommunicationRotationGroupMemberEntity;
  eligibility: RotationMemberEligibility;
};

@Injectable()
export class CommunicationRotationService {
  private readonly logger = new Logger(CommunicationRotationService.name);

  constructor(
    // eslint-disable-next-line twenty/prefer-workspace-scoped-repository -- every query scopes explicitly by workspaceId
    @InjectRepository(CommunicationRotationGroupEntity)
    private readonly rotationGroupRepository: Repository<CommunicationRotationGroupEntity>,
    private readonly redisClientService: RedisClientService,
    private readonly twentyConfigService: TwentyConfigService,
    @Optional()
    @InjectCacheStorage(CacheStorageNamespace.ModuleMessaging)
    private readonly messagingCacheStorage?: CacheStorageService,
    @Optional()
    // eslint-disable-next-line twenty/prefer-workspace-scoped-repository -- every query scopes explicitly by workspaceId
    @InjectRepository(CommunicationRotationGroupMemberEntity)
    private readonly rotationGroupMemberRepository?: Repository<CommunicationRotationGroupMemberEntity>,
  ) {}

  async selectSender({
    workspaceId,
    rotationGroupId,
    expectedChannelKind,
    actionKind,
    stickySender,
    recipientEmail,
    now = new Date(),
  }: {
    workspaceId: string;
    rotationGroupId: string;
    expectedChannelKind: CommunicationChannelKind;
    actionKind: RotationActionKind;
    stickySender?: SelectedRotationSender | null;
    recipientEmail?: string | null;
    now?: Date;
  }): Promise<RotationSelectionResult> {
    const group = await this.rotationGroupRepository.findOne({
      where: { id: rotationGroupId, workspaceId },
      relations: {
        members: {
          messageChannel: {
            connectedAccount: true,
          },
        },
      },
    });

    if (!isDefined(group)) {
      return {
        status: 'UNAVAILABLE',
        reason: `Rotation group ${rotationGroupId} not found`,
      };
    }

    if (!group.isActive) {
      return {
        status: 'UNAVAILABLE',
        reason: `Rotation group "${group.name}" is inactive`,
      };
    }

    if (group.channelKind !== expectedChannelKind) {
      return {
        status: 'UNAVAILABLE',
        reason: `Rotation group "${group.name}" is configured for ${group.channelKind}, not ${expectedChannelKind}`,
      };
    }

    const orderedMembers = this.sortMembers(group.members ?? []);

    if (orderedMembers.length === 0) {
      return {
        status: 'UNAVAILABLE',
        reason: `Rotation group "${group.name}" has no accounts configured`,
      };
    }

    const evaluatedMembers: EvaluatedMember[] = await Promise.all(
      orderedMembers.map(async (member) => ({
        member,
        eligibility: await this.evaluateMemberEligibility({
          workspaceId,
          channelKind: group.channelKind,
          member,
          actionKind,
          now,
        }),
      })),
    );

    const recipientDomain = isDefined(recipientEmail)
      ? (getDomainFromEmail(recipientEmail)?.toLowerCase() ?? null)
      : null;

    let effectiveStickyChannelId: string | null =
      stickySender?.messageChannelId ?? null;

    if (
      !isDefined(effectiveStickyChannelId) &&
      group.stickyPerRecipient &&
      group.stickyScope === CommunicationRotationStickyScope.COMPANY_DOMAIN &&
      isDefined(recipientDomain)
    ) {
      effectiveStickyChannelId = await this.readDomainStickyChannelId({
        workspaceId,
        rotationGroupId: group.id,
        recipientDomain,
      });
    }

    if (group.stickyPerRecipient && isDefined(effectiveStickyChannelId)) {
      const stickyEntry = evaluatedMembers.find(
        (entry) => entry.member.messageChannelId === effectiveStickyChannelId,
      );

      if (isDefined(stickyEntry)) {
        if (stickyEntry.eligibility.eligible) {
          return {
            status: 'SELECTED',
            sender: buildResolvedSenderFromChannel(
              stickyEntry.member.messageChannel,
            ),
          };
        }

        // Preserve conversation/thread continuity when the sticky account is only temporarily capped or outside active hours.
        if (
          stickyEntry.eligibility.isHealthy &&
          isDefined(stickyEntry.eligibility.retryAt)
        ) {
          return {
            status: 'DEFER',
            retryAt: stickyEntry.eligibility.retryAt,
            reason: stickyEntry.eligibility.reason,
          };
        }
      }

      if (!group.failoverEnabled) {
        return {
          status: 'UNAVAILABLE',
          reason:
            'Assigned rotation account is unavailable and automatic failover is disabled',
        };
      }
    }

    const eligibleMembers = evaluatedMembers.filter(
      (entry) => entry.eligibility.eligible,
    );

    if (eligibleMembers.length === 0) {
      const retryCandidates = evaluatedMembers
        .map((entry) => entry.eligibility.retryAt)
        .filter(isDefined)
        .sort((left, right) => left.getTime() - right.getTime());

      if (retryCandidates.length > 0) {
        return {
          status: 'DEFER',
          retryAt: retryCandidates[0],
          reason: 'ALL_ACCOUNTS_TEMPORARILY_UNAVAILABLE',
        };
      }

      return {
        status: 'UNAVAILABLE',
        reason: `No healthy enabled accounts available in rotation group "${group.name}"`,
      };
    }

    let candidatePool = evaluatedMembers;
    let eligiblePool = eligibleMembers;

    if (
      group.channelKind === CommunicationChannelKind.EMAIL &&
      group.espMatchingEnabled &&
      isDefined(recipientDomain)
    ) {
      const espProvider =
        await this.resolveRecipientEspProvider(recipientDomain);
      const espMatched = this.filterMembersByEspProvider(
        eligibleMembers,
        espProvider,
      );

      if (espMatched.length > 0) {
        const espMatchedIds = new Set(
          espMatched.map((entry) => entry.member.id),
        );

        eligiblePool = espMatched;
        candidatePool = evaluatedMembers.map((entry) =>
          espMatchedIds.has(entry.member.id)
            ? entry
            : {
                ...entry,
                eligibility: { ...entry.eligibility, eligible: false },
              },
        );
      }
    }

    const chosen =
      group.strategy === CommunicationRotationStrategy.LEAST_USED_TODAY
        ? this.pickLeastUsedMember(eligiblePool)
        : await this.pickRoundRobinMember({
            workspaceId,
            rotationGroupId: group.id,
            orderedMembers: candidatePool,
          });

    const resolvedSender = buildResolvedSenderFromChannel(
      chosen.member.messageChannel,
    );

    if (
      group.stickyPerRecipient &&
      group.stickyScope === CommunicationRotationStickyScope.COMPANY_DOMAIN &&
      isDefined(recipientDomain)
    ) {
      await this.writeDomainStickyChannelId({
        workspaceId,
        rotationGroupId: group.id,
        recipientDomain,
        messageChannelId: resolvedSender.messageChannelId,
      });
    }

    return {
      status: 'SELECTED',
      sender: resolvedSender,
    };
  }

  async simulateNextPicks({
    workspaceId,
    rotationGroupId,
    count = 5,
    recipientEmail,
    now = new Date(),
  }: {
    workspaceId: string;
    rotationGroupId: string;
    count?: number;
    recipientEmail?: string | null;
    now?: Date;
  }): Promise<{
    matchedEspProvider: string | null;
    nextPicks: Array<{
      pickNumber: number;
      messageChannelId: string;
      handle: string;
      displayName: string | null;
      provider: ConnectedAccountProvider;
      sentToday: number;
      effectiveDailyCap: number | null;
    }>;
    skippedMembers: Array<{
      messageChannelId: string;
      handle: string;
      reason: string;
      retryAt: Date | null;
    }>;
  }> {
    const group = await this.rotationGroupRepository.findOne({
      where: { id: rotationGroupId, workspaceId },
      relations: {
        members: {
          messageChannel: {
            connectedAccount: true,
          },
        },
      },
    });

    if (!isDefined(group)) {
      return { matchedEspProvider: null, nextPicks: [], skippedMembers: [] };
    }

    const orderedMembers = this.sortMembers(group.members ?? []);
    const actionKind: RotationActionKind =
      group.channelKind === CommunicationChannelKind.LINKEDIN
        ? 'LINKEDIN_DM'
        : 'EMAIL';

    const evaluatedMembers: EvaluatedMember[] = await Promise.all(
      orderedMembers.map(async (member) => ({
        member,
        eligibility: await this.evaluateMemberEligibility({
          workspaceId,
          channelKind: group.channelKind,
          member,
          actionKind,
          now,
        }),
      })),
    );

    const skippedMembers = evaluatedMembers
      .filter((entry) => !entry.eligibility.eligible)
      .map((entry) => ({
        messageChannelId: entry.member.messageChannelId,
        handle:
          entry.member.messageChannel?.connectedAccount?.handle ??
          entry.member.messageChannel?.handle ??
          entry.member.messageChannelId,
        reason: entry.eligibility.reason,
        retryAt: entry.eligibility.retryAt,
      }));

    let eligible = evaluatedMembers.filter(
      (entry) => entry.eligibility.eligible,
    );
    let matchedEspProvider: string | null = null;

    const recipientDomain = isDefined(recipientEmail)
      ? (getDomainFromEmail(recipientEmail)?.toLowerCase() ?? null)
      : null;

    if (
      group.channelKind === CommunicationChannelKind.EMAIL &&
      group.espMatchingEnabled &&
      isDefined(recipientDomain)
    ) {
      const espProvider =
        await this.resolveRecipientEspProvider(recipientDomain);

      matchedEspProvider = espProvider;
      const espMatched = this.filterMembersByEspProvider(eligible, espProvider);

      if (espMatched.length > 0) {
        eligible = espMatched;
      }
    }

    if (eligible.length === 0) {
      return { matchedEspProvider, nextPicks: [], skippedMembers };
    }

    const clampedCount = Math.max(1, Math.min(20, count));
    const simulatedCounts = new Map(
      eligible.map((entry) => [entry.member.id, entry.eligibility.sentToday]),
    );

    let simulatedCursor = 0;

    if (group.strategy === CommunicationRotationStrategy.ROUND_ROBIN) {
      try {
        const rawCursor = await this.redisClientService
          .getClient()
          .get(`rotation-group:${workspaceId}:${group.id}:cursor`);

        simulatedCursor = Number.parseInt(rawCursor ?? '0', 10) || 0;
      } catch {
        simulatedCursor = 0;
      }
    }

    const nextPicks: Array<{
      pickNumber: number;
      messageChannelId: string;
      handle: string;
      displayName: string | null;
      provider: ConnectedAccountProvider;
      sentToday: number;
      effectiveDailyCap: number | null;
    }> = [];

    for (let step = 0; step < clampedCount; step++) {
      const availableForStep = eligible.filter((entry) => {
        const currentSent = simulatedCounts.get(entry.member.id) ?? 0;

        return (
          !isDefined(entry.eligibility.effectiveDailyCap) ||
          currentSent < entry.eligibility.effectiveDailyCap
        );
      });

      if (availableForStep.length === 0) {
        break;
      }

      const chosen =
        group.strategy === CommunicationRotationStrategy.LEAST_USED_TODAY
          ? [...availableForStep].sort((left, right) => {
              const leftSent = simulatedCounts.get(left.member.id) ?? 0;
              const rightSent = simulatedCounts.get(right.member.id) ?? 0;
              const leftRatio = isDefined(left.eligibility.effectiveDailyCap)
                ? leftSent / Math.max(1, left.eligibility.effectiveDailyCap)
                : leftSent;
              const rightRatio = isDefined(right.eligibility.effectiveDailyCap)
                ? rightSent / Math.max(1, right.eligibility.effectiveDailyCap)
                : rightSent;

              if (leftRatio !== rightRatio) {
                return leftRatio - rightRatio;
              }

              return left.member.position - right.member.position;
            })[0]
          : availableForStep[simulatedCursor++ % availableForStep.length];

      const currentSent = simulatedCounts.get(chosen.member.id) ?? 0;

      nextPicks.push({
        pickNumber: step + 1,
        messageChannelId: chosen.member.messageChannelId,
        handle:
          chosen.member.messageChannel.connectedAccount?.handle ??
          chosen.member.messageChannel.handle,
        displayName:
          chosen.member.messageChannel.displayName ??
          chosen.member.messageChannel.connectedAccount?.name ??
          null,
        provider: chosen.member.messageChannel.connectedAccount.provider,
        sentToday: currentSent,
        effectiveDailyCap: chosen.eligibility.effectiveDailyCap,
      });

      simulatedCounts.set(chosen.member.id, currentSent + 1);
    }

    return { matchedEspProvider, nextPicks, skippedMembers };
  }

  async recordSend({
    workspaceId,
    messageChannelId,
    now = new Date(),
  }: {
    workspaceId: string;
    messageChannelId: string;
    now?: Date;
  }): Promise<void> {
    const key = this.getRotationDailyCountKey(
      workspaceId,
      messageChannelId,
      now,
    );

    try {
      const client = this.redisClientService.getClient();
      const count = await client.incr(key);

      if (count === 1) {
        await client.expire(key, TWO_DAYS_SECONDS);
      }
    } catch (error) {
      this.logger.warn(
        `Failed to record rotation daily send count for channel ${messageChannelId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  // Rolling 24h circuit-breaker: quarantines a member when hard-bounce rate crosses its group's threshold or on spam complaint.
  async recordDeliveryFeedback({
    workspaceId,
    senderKey,
    outcome,
    now = new Date(),
  }: {
    workspaceId: string;
    senderKey: string;
    outcome: 'BOUNCED' | 'COMPLAINED';
    now?: Date;
  }): Promise<void> {
    if (!this.rotationGroupMemberRepository) {
      return;
    }

    const dateKey = getDateBucketKey('UTC', now);
    const bounceKey = `rotation-group:feedback:${workspaceId}:${senderKey}:${outcome.toLowerCase()}:${dateKey}`;
    const pacerKey = `campaign:pacer:${workspaceId}:${senderKey}:daily:${dateKey}`;

    let failureCount = 1;
    let sentToday = 0;

    try {
      const client = this.redisClientService.getClient();

      failureCount = await client.incr(bounceKey);
      if (failureCount === 1) {
        await client.expire(bounceKey, TWO_DAYS_SECONDS);
      }

      const pacerRaw = await client.get(pacerKey);

      sentToday = Number.parseInt(pacerRaw ?? '0', 10) || 0;
    } catch {
      return;
    }

    const members = await this.rotationGroupMemberRepository.find({
      where: { workspaceId, isEnabled: true },
      relations: {
        rotationGroup: true,
        messageChannel: { connectedAccount: true },
      },
    });

    const matchingMembers = members.filter((member) => {
      if (!isDefined(member.messageChannel?.connectedAccount)) {
        return false;
      }

      return (
        buildResolvedSenderFromChannel(member.messageChannel).senderKey ===
        senderKey
      );
    });

    const quarantineUntil = new Date(now.getTime() + ONE_DAY_MS);

    for (const member of matchingMembers) {
      const group = member.rotationGroup;

      if (!isDefined(group)) {
        continue;
      }

      if (outcome === 'COMPLAINED') {
        await this.rotationGroupMemberRepository.update(
          { id: member.id, workspaceId },
          {
            quarantinedUntil: quarantineUntil,
            quarantineReason: 'Spam complaint detected (auto-quarantined 24h)',
          },
        );
        continue;
      }

      const threshold = group.bounceRateQuarantineThreshold;
      const minSamples = Math.max(1, group.quarantineMinSampleSize ?? 20);
      const denominator = Math.max(sentToday, failureCount);

      if (
        isDefined(threshold) &&
        threshold > 0 &&
        denominator >= minSamples &&
        (failureCount / denominator) * 100 >= threshold
      ) {
        const pct = Math.round((failureCount / denominator) * 1000) / 10;

        await this.rotationGroupMemberRepository.update(
          { id: member.id, workspaceId },
          {
            quarantinedUntil: quarantineUntil,
            quarantineReason: `Bounce rate ${pct}% exceeded ${threshold}% threshold (${failureCount}/${denominator})`,
          },
        );
      }
    }
  }

  async clearMemberQuarantine({
    workspaceId,
    memberId,
  }: {
    workspaceId: string;
    memberId: string;
  }): Promise<boolean> {
    if (!this.rotationGroupMemberRepository) {
      return false;
    }

    const result = await this.rotationGroupMemberRepository.update(
      { id: memberId, workspaceId },
      { quarantinedUntil: null, quarantineReason: null },
    );

    return (result.affected ?? 0) > 0;
  }

  async evaluateMemberEligibility({
    workspaceId,
    channelKind,
    member,
    actionKind,
    now = new Date(),
  }: {
    workspaceId: string;
    channelKind: CommunicationChannelKind;
    member: CommunicationRotationGroupMemberEntity;
    actionKind: RotationActionKind;
    now?: Date;
  }): Promise<RotationMemberEligibility> {
    const channel = member.messageChannel;
    const connectedAccount = channel?.connectedAccount;

    if (!member.isEnabled) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'DISABLED',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (!isDefined(channel) || !isDefined(connectedAccount)) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'NOT_SEND_CAPABLE',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (isDefined(connectedAccount.archivedAt)) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'ARCHIVED',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (isDefined(connectedAccount.authFailedAt)) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'AUTH_FAILED',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (
      connectedAccount.scope === 'USER' &&
      connectedAccount.allowWorkspaceRotation === false
    ) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'ROTATION_OPTED_OUT',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (
      isDefined(member.quarantinedUntil) &&
      member.quarantinedUntil.getTime() > now.getTime()
    ) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'QUARANTINED',
        retryAt: member.quarantinedUntil,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (!isChannelCompatibleWithKind(channel, channelKind)) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'NOT_SEND_CAPABLE',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (
      isDefined(channel.throttleRetryAfter) &&
      channel.throttleRetryAfter.getTime() > now.getTime()
    ) {
      return {
        eligible: false,
        isHealthy: true,
        reason: 'THROTTLED',
        retryAt: channel.throttleRetryAfter,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    if (channelKind === CommunicationChannelKind.EMAIL) {
      return this.evaluateEmailMember({
        workspaceId,
        member,
        now,
      });
    }

    if (channelKind === CommunicationChannelKind.LINKEDIN) {
      return this.evaluateLinkedInMember({
        member,
        actionKind,
        now,
      });
    }

    return {
      eligible: false,
      isHealthy: false,
      reason: 'NOT_SEND_CAPABLE',
      retryAt: null,
      sentToday: 0,
      effectiveDailyCap: member.dailySendCapOverride ?? null,
    };
  }

  private sortMembers(
    members: CommunicationRotationGroupMemberEntity[],
  ): CommunicationRotationGroupMemberEntity[] {
    return [...members].sort((left, right) => {
      if (left.position !== right.position) {
        return left.position - right.position;
      }

      return left.createdAt.getTime() - right.createdAt.getTime();
    });
  }

  private filterMembersByEspProvider(
    members: EvaluatedMember[],
    espProvider: EspProviderHint,
  ): EvaluatedMember[] {
    if (espProvider === 'google') {
      return members.filter(
        (entry) =>
          entry.member.messageChannel.connectedAccount.provider ===
          ConnectedAccountProvider.GOOGLE,
      );
    }

    if (espProvider === 'microsoft') {
      return members.filter(
        (entry) =>
          entry.member.messageChannel.connectedAccount.provider ===
          ConnectedAccountProvider.MICROSOFT,
      );
    }

    return [];
  }

  private async resolveRecipientEspProvider(
    recipientDomain: string,
  ): Promise<EspProviderHint> {
    const cacheKey = `rotation-group:mx-provider:${recipientDomain}`;

    try {
      const cached = await this.redisClientService.getClient().get(cacheKey);

      if (cached === 'google' || cached === 'microsoft' || cached === 'other') {
        return cached;
      }
    } catch {
      // Proceed to DNS lookup
    }

    let provider: EspProviderHint = 'other';

    try {
      const mxRecords = await dnsPromises.resolveMx(recipientDomain);

      provider = classifyMxHostsToEspProvider(
        mxRecords.map((record) => record.exchange),
      );
    } catch {
      provider = 'other';
    }

    try {
      await this.redisClientService
        .getClient()
        .set(cacheKey, provider, 'EX', ONE_DAY_SECONDS);
    } catch {
      // Non-fatal cache write error
    }

    return provider;
  }

  private async readDomainStickyChannelId({
    workspaceId,
    rotationGroupId,
    recipientDomain,
  }: {
    workspaceId: string;
    rotationGroupId: string;
    recipientDomain: string;
  }): Promise<string | null> {
    try {
      return await this.redisClientService
        .getClient()
        .get(
          `rotation-group:domain-sticky:${workspaceId}:${rotationGroupId}:${recipientDomain}`,
        );
    } catch {
      return null;
    }
  }

  private async writeDomainStickyChannelId({
    workspaceId,
    rotationGroupId,
    recipientDomain,
    messageChannelId,
  }: {
    workspaceId: string;
    rotationGroupId: string;
    recipientDomain: string;
    messageChannelId: string;
  }): Promise<void> {
    try {
      await this.redisClientService
        .getClient()
        .set(
          `rotation-group:domain-sticky:${workspaceId}:${rotationGroupId}:${recipientDomain}`,
          messageChannelId,
          'EX',
          THIRTY_DAYS_SECONDS,
        );
    } catch {
      // Non-fatal
    }
  }

  private async evaluateEmailMember({
    workspaceId,
    member,
    now,
  }: {
    workspaceId: string;
    member: CommunicationRotationGroupMemberEntity;
    now: Date;
  }): Promise<RotationMemberEligibility> {
    const channel = member.messageChannel;
    const connectedAccount = channel.connectedAccount;
    const isLogDriver =
      this.twentyConfigService.get('EMAILING_DOMAIN_DRIVER') ===
      EmailingDomainDriver.LOG;

    if (channel.type === MessageChannelType.EMAIL_GROUP) {
      if (
        !isLogDriver &&
        !isDefined(connectedAccount.connectionParameters?.SMTP)
      ) {
        return {
          eligible: false,
          isHealthy: false,
          reason: 'NOT_SEND_CAPABLE',
          retryAt: null,
          sentToday: 0,
          effectiveDailyCap: member.dailySendCapOverride ?? null,
        };
      }
    } else if (
      !canConnectedAccountPerformEmailOperation({
        connectedAccount,
        operation: EmailOperation.SEND,
      })
    ) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'NOT_SEND_CAPABLE',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    const sender = buildResolvedSenderFromChannel(channel);
    const sentToday = await this.readEmailSentToday({
      workspaceId,
      messageChannelId: channel.id,
      senderKey: sender.senderKey,
      now,
    });
    const { effectiveDailyCap, isWarmingUp } = computeEmailWarmupDailyCap({
      warmupEnabled: member.warmupEnabled ?? false,
      warmupStartCap: member.warmupStartCap,
      warmupIncrement: member.warmupIncrement,
      warmupIntervalDays: member.warmupIntervalDays,
      warmupStartedAt: member.warmupStartedAt ?? member.createdAt,
      dailySendCapOverride: member.dailySendCapOverride,
      now,
    });

    if (isDefined(effectiveDailyCap) && sentToday >= effectiveDailyCap) {
      return {
        eligible: false,
        isHealthy: true,
        reason: 'DAILY_CAP',
        retryAt: computeNextUtcMidnight(now),
        sentToday,
        effectiveDailyCap,
        isWarmingUp,
      };
    }

    return {
      eligible: true,
      isHealthy: true,
      reason: 'OK',
      retryAt: null,
      sentToday,
      effectiveDailyCap,
      isWarmingUp,
    };
  }

  private async evaluateLinkedInMember({
    member,
    actionKind,
    now,
  }: {
    member: CommunicationRotationGroupMemberEntity;
    actionKind: RotationActionKind;
    now: Date;
  }): Promise<RotationMemberEligibility> {
    const channel = member.messageChannel;
    const connectedAccount = channel.connectedAccount;

    if (!channel.isSyncEnabled) {
      return {
        eligible: false,
        isHealthy: false,
        reason: 'SYNC_PAUSED',
        retryAt: null,
        sentToday: 0,
        effectiveDailyCap: member.dailySendCapOverride ?? null,
      };
    }

    const rawConfig = isPlainObject(connectedAccount.oidcTokenClaims)
      ? connectedAccount.oidcTokenClaims
      : {};
    const timezone =
      typeof rawConfig.timezone === 'string' && rawConfig.timezone.length > 0
        ? rawConfig.timezone
        : LINKEDIN_DEFAULT_TIMEZONE;
    const activeHoursEnabled =
      typeof rawConfig.activeHoursEnabled === 'boolean'
        ? rawConfig.activeHoursEnabled
        : false;
    const activeHoursStart =
      typeof rawConfig.activeHoursStart === 'number'
        ? rawConfig.activeHoursStart
        : LINKEDIN_DEFAULT_ACTIVE_HOURS_START;
    const activeHoursEnd =
      typeof rawConfig.activeHoursEnd === 'number'
        ? rawConfig.activeHoursEnd
        : LINKEDIN_DEFAULT_ACTIVE_HOURS_END;
    const isWarmupEnabled =
      typeof rawConfig.isWarmupEnabled === 'boolean'
        ? rawConfig.isWarmupEnabled
        : true;
    const dailySendLimit =
      typeof rawConfig.dailySendLimit === 'number'
        ? rawConfig.dailySendLimit
        : LINKEDIN_DEFAULT_DAILY_SEND_LIMIT;
    const dailyNewConversationLimit =
      typeof rawConfig.dailyNewConversationLimit === 'number'
        ? rawConfig.dailyNewConversationLimit
        : LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT;

    const isConnectionAction = actionKind === 'LINKEDIN_CONNECTION';
    const baseDailyCap = isConnectionAction
      ? computeEffectiveLinkedInConnectionLimits({
          dailyConnectionLimit: LINKEDIN_DEFAULT_DAILY_CONNECTION_LIMIT,
          isWarmupEnabled,
          accountCreatedAt: connectedAccount.createdAt,
          nowMs: now.getTime(),
        }).effectiveDailyConnectionLimit
      : computeEffectiveLinkedInLimits({
          dailySendLimit,
          dailyNewConversationLimit,
          isWarmupEnabled,
          accountCreatedAt: connectedAccount.createdAt,
          nowMs: now.getTime(),
        }).effectiveDailySendLimit;

    const effectiveDailyCap = isDefined(member.dailySendCapOverride)
      ? Math.min(baseDailyCap, member.dailySendCapOverride)
      : baseDailyCap;

    const sentToday = await this.readLinkedInSentToday({
      connectedAccountId: connectedAccount.id,
      isConnectionAction,
      timezone,
      now,
    });

    if (
      !isWithinLinkedInActiveHours({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now,
      })
    ) {
      const delayMs = computeNextActiveHoursDelayMs({
        activeHoursEnabled,
        activeHoursStart,
        activeHoursEnd,
        timezone,
        now,
      });

      return {
        eligible: false,
        isHealthy: true,
        reason: 'OUTSIDE_ACTIVE_HOURS',
        retryAt: new Date(now.getTime() + delayMs),
        sentToday,
        effectiveDailyCap,
      };
    }

    if (sentToday >= effectiveDailyCap) {
      return {
        eligible: false,
        isHealthy: true,
        reason: 'DAILY_CAP',
        retryAt: new Date(now.getTime() + ONE_DAY_MS / 24),
        sentToday,
        effectiveDailyCap,
      };
    }

    return {
      eligible: true,
      isHealthy: true,
      reason: 'OK',
      retryAt: null,
      sentToday,
      effectiveDailyCap,
    };
  }

  private pickLeastUsedMember(
    eligibleMembers: EvaluatedMember[],
  ): EvaluatedMember {
    return [...eligibleMembers].sort((left, right) => {
      const leftRatio = isDefined(left.eligibility.effectiveDailyCap)
        ? left.eligibility.sentToday /
          Math.max(1, left.eligibility.effectiveDailyCap)
        : left.eligibility.sentToday;
      const rightRatio = isDefined(right.eligibility.effectiveDailyCap)
        ? right.eligibility.sentToday /
          Math.max(1, right.eligibility.effectiveDailyCap)
        : right.eligibility.sentToday;

      if (leftRatio !== rightRatio) {
        return leftRatio - rightRatio;
      }

      if (left.eligibility.sentToday !== right.eligibility.sentToday) {
        return left.eligibility.sentToday - right.eligibility.sentToday;
      }

      return left.member.position - right.member.position;
    })[0];
  }

  private async pickRoundRobinMember({
    workspaceId,
    rotationGroupId,
    orderedMembers,
  }: {
    workspaceId: string;
    rotationGroupId: string;
    orderedMembers: EvaluatedMember[];
  }): Promise<EvaluatedMember> {
    let cursor = 0;

    try {
      const client = this.redisClientService.getClient();
      const cursorKey = `rotation-group:${workspaceId}:${rotationGroupId}:cursor`;
      const incremented = await client.incr(cursorKey);

      cursor = Math.max(0, incremented - 1);
    } catch (error) {
      this.logger.warn(
        `Rotation cursor Redis error for group ${rotationGroupId}; falling back to first eligible member: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const total = orderedMembers.length;

    for (let offset = 0; offset < total; offset++) {
      const candidate = orderedMembers[(cursor + offset) % total];

      if (candidate.eligibility.eligible) {
        return candidate;
      }
    }

    return orderedMembers.find((entry) => entry.eligibility.eligible)!;
  }

  private getRotationDailyCountKey(
    workspaceId: string,
    messageChannelId: string,
    now: Date,
  ): string {
    return `rotation-group:daily-count:${workspaceId}:${messageChannelId}:${getDateBucketKey('UTC', now)}`;
  }

  private async readEmailSentToday({
    workspaceId,
    messageChannelId,
    senderKey,
    now,
  }: {
    workspaceId: string;
    messageChannelId: string;
    senderKey: string;
    now: Date;
  }): Promise<number> {
    const dateKey = getDateBucketKey('UTC', now);
    const rotationKey = this.getRotationDailyCountKey(
      workspaceId,
      messageChannelId,
      now,
    );
    const pacerKey = `campaign:pacer:${workspaceId}:${senderKey}:daily:${dateKey}`;

    try {
      const client = this.redisClientService.getClient();
      const [rotationRaw, pacerRaw] = await Promise.all([
        client.get(rotationKey),
        client.get(pacerKey),
      ]);

      return Math.max(
        Number.parseInt(rotationRaw ?? '0', 10) || 0,
        Number.parseInt(pacerRaw ?? '0', 10) || 0,
      );
    } catch {
      return 0;
    }
  }

  private async readLinkedInSentToday({
    connectedAccountId,
    isConnectionAction,
    timezone,
    now,
  }: {
    connectedAccountId: string;
    isConnectionAction: boolean;
    timezone: string;
    now: Date;
  }): Promise<number> {
    if (!this.messagingCacheStorage) {
      return 0;
    }

    const dateBucket = getDateBucketKey(timezone, now);
    const countKey = isConnectionAction
      ? `linkedin:daily-conn-count:${connectedAccountId}:${dateBucket}`
      : `linkedin:daily-send-count:${connectedAccountId}:${dateBucket}`;
    const queuedKey = isConnectionAction
      ? `linkedin:queued-conn-count:${connectedAccountId}`
      : `linkedin:queued-send-count:${connectedAccountId}`;

    try {
      const [sent, queued] = await Promise.all([
        this.messagingCacheStorage.get<number>(countKey),
        this.messagingCacheStorage.get<number>(queuedKey),
      ]);

      return (
        (typeof sent === 'number' ? sent : 0) +
        (typeof queued === 'number' ? queued : 0)
      );
    } catch {
      return 0;
    }
  }
}
