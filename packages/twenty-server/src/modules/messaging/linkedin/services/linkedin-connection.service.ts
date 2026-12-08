import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { ConnectedAccountProvider } from 'twenty-shared/types';
import { isDefined, isValidUuid } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { PermissionsException } from 'src/engine/permissions/permissions.exception';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { type PersonWorkspaceEntity } from 'src/modules/person/standard-objects/person.workspace-entity';
import {
  LINKEDIN_CONNECTION_NOTE_MAX_LENGTH,
  LINKEDIN_VANITY_MAP_MAX_ENTRIES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import { type SendLinkedInConnectionRequestOutput } from 'src/modules/messaging/linkedin/dtos/send-linkedin-connection-request.output';
import { type LinkedInConnectionRequestJobData } from 'src/modules/messaging/linkedin/jobs/linkedin-connection-request.job';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import {
  computeNextActiveHoursDelayMs,
  isWithinLinkedInActiveHours,
  LinkedInSafetyGuardService,
} from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import {
  extractLinkedInVanitySlug,
  normalizeLinkedInProfileUrl,
  toLinkedInMailboxUrn,
} from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

const LINKEDIN_CONNECTION_JOB_NAME = 'LinkedInConnectionRequestJob';
const LINKEDIN_VANITY_MAP_TTL_MS = 90 * 24 * 60 * 60 * 1000;
const MAX_QUEUED_CONNECTION_RESCHEDULES = 3;

@Injectable()
export class LinkedInConnectionService {
  private readonly logger = new Logger(LinkedInConnectionService.name);

  constructor(
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    @InjectRepository(ConnectedAccountEntity)
    private readonly connectedAccountRepository: Repository<ConnectedAccountEntity>,
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly voyagerClient: LinkedInVoyagerClientService,
    private readonly safetyGuard: LinkedInSafetyGuardService,
    @InjectCacheStorage(CacheStorageNamespace.ModuleMessaging)
    private readonly cacheStorage: CacheStorageService,
    @InjectMessageQueue(MessageQueue.messagingQueue)
    private readonly messageQueueService: MessageQueueService,
  ) {}

  async sendConnectionRequest({
    workspaceId,
    messageChannelId,
    personId,
    linkedInUrl,
    note,
    callerAuthContext,
  }: {
    workspaceId: string;
    messageChannelId: string;
    personId?: string;
    linkedInUrl?: string;
    note?: string;
    callerAuthContext?: WorkspaceAuthContext;
  }): Promise<SendLinkedInConnectionRequestOutput> {
    const trimmedNote = note?.trim() ?? '';

    if (trimmedNote.length > LINKEDIN_CONNECTION_NOTE_MAX_LENGTH) {
      throw new LinkedInChannelException(
        `Connection note exceeds LinkedIn's ${LINKEDIN_CONNECTION_NOTE_MAX_LENGTH}-character limit`,
        LinkedInChannelExceptionCode.INVALID_INPUT,
        {
          userFriendlyMessage: msg`LinkedIn connection notes must be ${LINKEDIN_CONNECTION_NOTE_MAX_LENGTH} characters or fewer.`,
        },
      );
    }

    const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
      workspaceId,
      messageChannelId,
    });
    const { connectedAccount } = messageChannel;
    const config = this.credentialsService.readConfig(connectedAccount);

    let resolvedUrl = linkedInUrl?.trim() ?? '';
    let recipientName = '';

    if (isDefined(personId) && isValidUuid(personId)) {
      let person: PersonWorkspaceEntity | null = null;

      if (isDefined(callerAuthContext)) {
        try {
          person = await this.workspaceOrmManager.executeInWorkspaceContext(
            () =>
              this.workspaceOrmManager
                .getRepository<PersonWorkspaceEntity>('person')
                .findOne({ where: { id: personId } }),
            callerAuthContext,
          );
        } catch (error) {
          if (!(error instanceof PermissionsException)) {
            throw error;
          }
        }
      } else {
        person = await this.workspaceOrmManager.executeInWorkspaceContext(
          () =>
            this.workspaceOrmManager
              .getRepositoryWithoutPermissionChecks<PersonWorkspaceEntity>(
                'person',
              )
              .findOne({ where: { id: personId } }),
          buildSystemAuthContext(workspaceId),
        );
      }

      if (isDefined(person)) {
        if (!isNonEmptyString(resolvedUrl)) {
          resolvedUrl = person.linkedinLink?.primaryLinkUrl ?? '';
        }
        recipientName =
          `${person.name?.firstName ?? ''} ${person.name?.lastName ?? ''}`.trim();
      }
    }

    const vanitySlug = extractLinkedInVanitySlug(resolvedUrl);

    if (!isDefined(vanitySlug)) {
      throw new LinkedInChannelException(
        `Invalid or missing LinkedIn profile URL for connection request`,
        LinkedInChannelExceptionCode.RECIPIENT_NOT_FOUND,
        {
          userFriendlyMessage: msg`This contact does not have a valid LinkedIn profile URL.`,
        },
      );
    }

    const admission = await this.safetyGuard.admitConnectionOrReserveSlot({
      connectedAccountId: connectedAccount.id,
      isWarmupEnabled: config.isWarmupEnabled,
      accountCreatedAt: connectedAccount.createdAt,
      activeHoursEnabled: config.activeHoursEnabled,
      activeHoursStart: config.activeHoursStart,
      activeHoursEnd: config.activeHoursEnd,
      timezone: config.timezone,
    });

    const normalizedUrl = normalizeLinkedInProfileUrl(vanitySlug);
    const credentials =
      this.credentialsService.extractCredentialsOrThrow(connectedAccount);
    const clientOptions =
      this.credentialsService.buildClientOptions(connectedAccount);

    let resolvedProfileUrn: string;

    try {
      const resolved = await this.voyagerClient.resolveProfileUrnByVanity(
        credentials,
        vanitySlug,
        clientOptions,
      );

      resolvedProfileUrn = resolved.profileUrn;

      if (!isNonEmptyString(recipientName)) {
        recipientName = resolved.fullName;
      }

      await this.persistVanityMapping({
        workspaceId,
        connectedAccount,
        profileUrn: resolved.profileUrn,
        vanityUrl: normalizedUrl,
      });
    } catch (error) {
      if (admission.mode === 'queued') {
        await this.safetyGuard
          .releaseQueuedConnectionSlot(connectedAccount.id)
          .catch(() => undefined);
      } else {
        await this.safetyGuard
          .releaseImmediateConnectionReservation(
            connectedAccount.id,
            admission.reservationUntilMs,
          )
          .catch(() => undefined);
      }

      if (
        error instanceof LinkedInChannelException &&
        error.shouldTripCircuitBreaker
      ) {
        await this.safetyGuard.tripCircuitBreaker({
          workspaceId,
          connectedAccountId: connectedAccount.id,
          messageChannelId: messageChannel.id,
          reason: error.message,
        });
      }

      throw error;
    }

    if (admission.mode === 'queued') {
      try {
        await this.messageQueueService.add<LinkedInConnectionRequestJobData>(
          LINKEDIN_CONNECTION_JOB_NAME,
          {
            workspaceId,
            messageChannelId,
            connectedAccountId: connectedAccount.id,
            recipientProfileUrn: resolvedProfileUrn,
            recipientLinkedInUrl: normalizedUrl,
            note: isNonEmptyString(trimmedNote) ? trimmedNote : undefined,
          },
          {
            workspaceId,
            isWorkspaceJob: true,
            delay: admission.delayMs,
            retryLimit: 0,
          },
        );
      } catch (error) {
        await this.safetyGuard
          .releaseQueuedConnectionSlot(connectedAccount.id)
          .catch(() => undefined);
        throw error;
      }

      const scheduledDelaySeconds = Math.round(admission.delayMs / 1000);

      this.logger.log(
        `Queued LinkedIn connection request to ${normalizedUrl} for channel ${messageChannelId} (delay ${scheduledDelaySeconds}s)`,
      );

      return {
        status: 'QUEUED',
        recipientName: recipientName || vanitySlug,
        recipientLinkedInUrl: normalizedUrl,
        scheduledDelaySeconds,
      };
    }

    try {
      await this.voyagerClient.sendConnectionRequest(
        credentials,
        resolvedProfileUrn,
        trimmedNote,
        clientOptions,
      );
    } catch (error) {
      await this.safetyGuard
        .releaseImmediateConnectionReservation(
          connectedAccount.id,
          admission.reservationUntilMs,
        )
        .catch(() => undefined);

      if (
        error instanceof LinkedInChannelException &&
        error.shouldTripCircuitBreaker
      ) {
        await this.safetyGuard.tripCircuitBreaker({
          workspaceId,
          connectedAccountId: connectedAccount.id,
          messageChannelId: messageChannel.id,
          reason: error.message,
        });
      }

      throw error;
    }

    await this.safetyGuard.recordSuccessfulConnection(
      connectedAccount.id,
      Math.random,
      config.timezone,
    );

    return {
      status: 'SENT',
      recipientName: recipientName || vanitySlug,
      recipientLinkedInUrl: normalizedUrl,
      scheduledDelaySeconds: 0,
    };
  }

  async executeQueuedConnectionRequest(
    data: LinkedInConnectionRequestJobData,
  ): Promise<void> {
    let resolvedConnectedAccountId = data.connectedAccountId;
    let rescheduled = false;
    const currentRescheduleCount = data.rescheduleCount ?? 0;

    try {
      const messageChannel = await this.loadActiveLinkedInChannelOrThrow({
        workspaceId: data.workspaceId,
        messageChannelId: data.messageChannelId,
      });
      const { connectedAccount } = messageChannel;

      resolvedConnectedAccountId = connectedAccount.id;
      const config = this.credentialsService.readConfig(connectedAccount);

      if (
        !isWithinLinkedInActiveHours({
          activeHoursEnabled: config.activeHoursEnabled,
          activeHoursStart: config.activeHoursStart,
          activeHoursEnd: config.activeHoursEnd,
          timezone: config.timezone,
        })
      ) {
        if (currentRescheduleCount < MAX_QUEUED_CONNECTION_RESCHEDULES) {
          const minDelayMs = computeNextActiveHoursDelayMs({
            activeHoursEnabled: config.activeHoursEnabled,
            activeHoursStart: config.activeHoursStart,
            activeHoursEnd: config.activeHoursEnd,
            timezone: config.timezone,
          });
          const { delayMs } =
            await this.safetyGuard.rescheduleQueuedConnectionSlot(
              connectedAccount.id,
              minDelayMs,
            );

          await this.messageQueueService.add<LinkedInConnectionRequestJobData>(
            LINKEDIN_CONNECTION_JOB_NAME,
            { ...data, rescheduleCount: currentRescheduleCount + 1 },
            {
              workspaceId: data.workspaceId,
              isWorkspaceJob: true,
              delay: delayMs,
              retryLimit: 0,
            },
          );
          rescheduled = true;
          this.logger.log(
            `Rescheduled queued LinkedIn connection request until next active hours window (${Math.round(delayMs / 60_000)}m)`,
          );

          return;
        }

        this.safetyGuard.assertWithinActiveHoursOrThrow({
          activeHoursEnabled: config.activeHoursEnabled,
          activeHoursStart: config.activeHoursStart,
          activeHoursEnd: config.activeHoursEnd,
          timezone: config.timezone,
        });
      }

      await this.safetyGuard.assertWithinConnectionLimitsOrThrow({
        connectedAccountId: connectedAccount.id,
        isWarmupEnabled: config.isWarmupEnabled,
        accountCreatedAt: connectedAccount.createdAt,
        timezone: config.timezone,
        includeQueued: false,
      });

      const credentials =
        this.credentialsService.extractCredentialsOrThrow(connectedAccount);
      const clientOptions =
        this.credentialsService.buildClientOptions(connectedAccount);

      try {
        await this.voyagerClient.sendConnectionRequest(
          credentials,
          data.recipientProfileUrn,
          data.note,
          clientOptions,
        );
      } catch (error) {
        if (
          error instanceof LinkedInChannelException &&
          error.shouldTripCircuitBreaker
        ) {
          await this.safetyGuard.tripCircuitBreaker({
            workspaceId: data.workspaceId,
            connectedAccountId: connectedAccount.id,
            messageChannelId: messageChannel.id,
            reason: error.message,
          });
        } else if (
          currentRescheduleCount < MAX_QUEUED_CONNECTION_RESCHEDULES &&
          (!(error instanceof LinkedInChannelException) ||
            error.code === LinkedInChannelExceptionCode.RATE_LIMITED ||
            error.code === LinkedInChannelExceptionCode.PROXY_ERROR ||
            error.code === LinkedInChannelExceptionCode.API_ERROR)
        ) {
          const minRetryDelayMs = 120_000 * 2 ** currentRescheduleCount;
          const { delayMs: retryDelayMs } =
            await this.safetyGuard.rescheduleQueuedConnectionSlot(
              connectedAccount.id,
              minRetryDelayMs,
            );

          await this.messageQueueService.add<LinkedInConnectionRequestJobData>(
            LINKEDIN_CONNECTION_JOB_NAME,
            { ...data, rescheduleCount: currentRescheduleCount + 1 },
            {
              workspaceId: data.workspaceId,
              isWorkspaceJob: true,
              delay: retryDelayMs,
              retryLimit: 0,
            },
          );
          rescheduled = true;

          return;
        }

        throw error;
      }

      await this.safetyGuard.recordSuccessfulConnection(
        connectedAccount.id,
        Math.random,
        config.timezone,
      );
    } finally {
      if (!rescheduled && isNonEmptyString(resolvedConnectedAccountId)) {
        await this.safetyGuard
          .releaseQueuedConnectionSlot(resolvedConnectedAccountId)
          .catch(() => undefined);
      }
    }
  }

  private async loadActiveLinkedInChannelOrThrow({
    workspaceId,
    messageChannelId,
  }: {
    workspaceId: string;
    messageChannelId: string;
  }): Promise<MessageChannelEntity> {
    const messageChannel = await this.messageChannelRepository.findOne({
      where: { id: messageChannelId, workspaceId },
      relations: { connectedAccount: true },
    });

    if (
      !isDefined(messageChannel) ||
      !isDefined(messageChannel.connectedAccount) ||
      messageChannel.connectedAccount.provider !==
        ConnectedAccountProvider.LINKEDIN
    ) {
      throw new LinkedInChannelException(
        `LinkedIn message channel ${messageChannelId} not found`,
        LinkedInChannelExceptionCode.CHANNEL_NOT_FOUND,
      );
    }

    if (
      !messageChannel.isSyncEnabled ||
      isDefined(messageChannel.connectedAccount.authFailedAt)
    ) {
      throw new LinkedInChannelException(
        `LinkedIn channel ${messageChannelId} is paused or failed authentication`,
        LinkedInChannelExceptionCode.CHANNEL_PAUSED,
      );
    }

    return messageChannel;
  }

  private async persistVanityMapping({
    workspaceId,
    connectedAccount,
    profileUrn,
    vanityUrl,
  }: {
    workspaceId: string;
    connectedAccount: ConnectedAccountEntity;
    profileUrn: string;
    vanityUrl: string;
  }): Promise<void> {
    const mailboxUrn = toLinkedInMailboxUrn(profileUrn);

    await this.cacheStorage.set(
      `linkedin:vanity-url:${workspaceId}:${mailboxUrn}`,
      vanityUrl,
      LINKEDIN_VANITY_MAP_TTL_MS,
    );

    await this.credentialsService.mergeChannelConfigAtomically({
      workspaceId,
      connectedAccountId: connectedAccount.id,
      buildPatch: (latestConfig) => {
        const nextMap: Record<string, string> = {
          ...(latestConfig.vanityUrlByMailboxUrn ?? {}),
          [mailboxUrn]: vanityUrl,
        };
        const entries = Object.entries(nextMap);
        const trimmedMap =
          entries.length > LINKEDIN_VANITY_MAP_MAX_ENTRIES
            ? Object.fromEntries(
                entries.slice(-LINKEDIN_VANITY_MAP_MAX_ENTRIES),
              )
            : nextMap;

        return { vanityUrlByMailboxUrn: trimmedMap };
      },
    });
  }
}
