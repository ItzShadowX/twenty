import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { isNonEmptyString } from '@sniptt/guards';
import { isDefined, isPlainObject } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import { CacheLockService } from 'src/engine/core-modules/cache-lock/cache-lock.service';
import { type EncryptedString } from 'src/engine/core-modules/secret-encryption/branded-strings/encrypted-string.type';
import { isEncryptedString } from 'src/engine/core-modules/secret-encryption/branded-strings/is-encrypted-string.util';
import { type PlaintextString } from 'src/engine/core-modules/secret-encryption/branded-strings/plaintext-string.type';
import { SecretEncryptionService } from 'src/engine/core-modules/secret-encryption/secret-encryption.service';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import {
  LINKEDIN_DEFAULT_ACTIVE_HOURS_END,
  LINKEDIN_DEFAULT_ACTIVE_HOURS_START,
  LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_DEFAULT_DAILY_SEND_LIMIT,
  LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
  LINKEDIN_DEFAULT_POLL_INTERVAL_MINUTES,
  LINKEDIN_DEFAULT_TIMEZONE,
  LINKEDIN_MAX_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_MAX_DAILY_SEND_LIMIT,
  LINKEDIN_MAX_HOURLY_SEND_LIMIT,
  LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
  LINKEDIN_MIN_DAILY_NEW_CONVERSATION_LIMIT,
  LINKEDIN_MIN_DAILY_SEND_LIMIT,
  LINKEDIN_MIN_HOURLY_SEND_LIMIT,
  LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
} from 'src/modules/messaging/linkedin/constants/linkedin-channel.constants';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import {
  type LinkedInChannelConfig,
  type LinkedInClientOptions,
  type LinkedInCredentials,
} from 'src/modules/messaging/linkedin/types/linkedin-channel-config.type';

@Injectable()
export class LinkedInChannelCredentialsService {
  constructor(
    private readonly secretEncryptionService: SecretEncryptionService,
    @Optional()
    @InjectRepository(ConnectedAccountEntity)
    private readonly connectedAccountRepository?: Repository<ConnectedAccountEntity>,
    @Optional()
    private readonly cacheLockService?: CacheLockService,
  ) {}

  async mergeChannelConfigAtomically({
    workspaceId,
    connectedAccountId,
    extraAccountUpdate,
    buildPatch,
  }: {
    workspaceId: string;
    connectedAccountId: string;
    extraAccountUpdate?: Record<string, unknown>;
    buildPatch: (
      latestConfig: LinkedInChannelConfig,
    ) => Partial<LinkedInChannelConfig>;
  }): Promise<void> {
    if (!this.connectedAccountRepository) {
      return;
    }

    const executeMerge = async () => {
      const latestAccount = await this.connectedAccountRepository!.findOne({
        where: { id: connectedAccountId, workspaceId },
      });

      if (!isDefined(latestAccount)) {
        return;
      }

      const latestConfig = this.readConfig(latestAccount);
      const patch = buildPatch(latestConfig);
      const mergedConfig: LinkedInChannelConfig = {
        ...latestConfig,
        ...patch,
      };

      await this.connectedAccountRepository!.update(
        { id: connectedAccountId, workspaceId },
        {
          ...(extraAccountUpdate ?? {}),
          oidcTokenClaims: mergedConfig as Record<string, unknown>,
        } as Record<string, unknown>,
      );
    };

    if (this.cacheLockService) {
      await this.cacheLockService.withLock(
        executeMerge,
        `linkedin:account-config:${workspaceId}:${connectedAccountId}`,
        { ttl: 10_000, maxRetries: 60, ms: 50 },
      );

      return;
    }

    await executeMerge();
  }

  encryptSecret(value: string, workspaceId: string): EncryptedString {
    return this.secretEncryptionService.encryptVersioned(
      value as PlaintextString,
      { workspaceId },
    );
  }

  decryptSecret(value: EncryptedString, workspaceId: string): string {
    return this.secretEncryptionService.decryptVersionedOrThrow(value, {
      workspaceId,
    });
  }

  extractCredentialsOrThrow(
    connectedAccount: Pick<
      ConnectedAccountEntity,
      'accessToken' | 'refreshToken' | 'workspaceId'
    > & { oidcTokenClaims?: ConnectedAccountEntity['oidcTokenClaims'] },
  ): LinkedInCredentials {
    if (
      !isDefined(connectedAccount.accessToken) ||
      !isDefined(connectedAccount.refreshToken) ||
      !isEncryptedString(connectedAccount.accessToken) ||
      !isEncryptedString(connectedAccount.refreshToken)
    ) {
      throw new LinkedInChannelException(
        'LinkedIn session cookies are missing or not encrypted',
        LinkedInChannelExceptionCode.INVALID_COOKIES,
      );
    }

    let extraCookies: Record<string, string> | undefined;

    if (isDefined(connectedAccount.oidcTokenClaims)) {
      const config = this.readConfig({
        oidcTokenClaims: connectedAccount.oidcTokenClaims,
      });

      if (
        isDefined(config.encryptedExtraCookies) &&
        isEncryptedString(config.encryptedExtraCookies)
      ) {
        try {
          const parsed = JSON.parse(
            this.decryptSecret(
              config.encryptedExtraCookies,
              connectedAccount.workspaceId,
            ),
          ) as unknown;

          if (isPlainObject(parsed)) {
            extraCookies = Object.fromEntries(
              Object.entries(parsed).filter(
                (entry): entry is [string, string] =>
                  typeof entry[1] === 'string' && isNonEmptyString(entry[1]),
              ),
            );
          }
        } catch {
          // Ignore malformed optional companion cookies
        }
      }
    }

    return {
      liAt: this.decryptSecret(
        connectedAccount.accessToken,
        connectedAccount.workspaceId,
      ),
      jsessionId: this.decryptSecret(
        connectedAccount.refreshToken,
        connectedAccount.workspaceId,
      ),
      ...(isDefined(extraCookies) && Object.keys(extraCookies).length > 0
        ? { extraCookies }
        : {}),
    };
  }

  encryptExtraCookies(
    extraCookies: Record<string, string> | undefined,
    workspaceId: string,
  ): EncryptedString | null {
    if (!isDefined(extraCookies) || Object.keys(extraCookies).length === 0) {
      return null;
    }

    return this.encryptSecret(JSON.stringify(extraCookies), workspaceId);
  }

  readConfig(
    connectedAccount: Pick<ConnectedAccountEntity, 'oidcTokenClaims'>,
  ): LinkedInChannelConfig {
    const raw = isPlainObject(connectedAccount.oidcTokenClaims)
      ? connectedAccount.oidcTokenClaims
      : {};

    const rawVanityMap = isPlainObject(raw.vanityUrlByMailboxUrn)
      ? Object.fromEntries(
          Object.entries(raw.vanityUrlByMailboxUrn).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === 'string' && isNonEmptyString(entry[1]),
          ),
        )
      : {};

    return {
      userAgent: typeof raw.userAgent === 'string' ? raw.userAgent : null,
      secChUa: typeof raw.secChUa === 'string' ? raw.secChUa : null,
      secChUaPlatform:
        typeof raw.secChUaPlatform === 'string' ? raw.secChUaPlatform : null,
      encryptedExtraCookies:
        typeof raw.encryptedExtraCookies === 'string' &&
        isEncryptedString(raw.encryptedExtraCookies)
          ? raw.encryptedExtraCookies
          : null,
      encryptedProxyUrl:
        typeof raw.encryptedProxyUrl === 'string' &&
        isEncryptedString(raw.encryptedProxyUrl)
          ? raw.encryptedProxyUrl
          : null,
      proxyHostDisplay:
        typeof raw.proxyHostDisplay === 'string' ? raw.proxyHostDisplay : null,
      initialProxyIp:
        typeof raw.initialProxyIp === 'string' ? raw.initialProxyIp : null,
      initialProxyCountry:
        typeof raw.initialProxyCountry === 'string'
          ? raw.initialProxyCountry
          : null,
      lastProxyIp: typeof raw.lastProxyIp === 'string' ? raw.lastProxyIp : null,
      lastProxyCountry:
        typeof raw.lastProxyCountry === 'string' ? raw.lastProxyCountry : null,
      lastProxyCheckedAt:
        typeof raw.lastProxyCheckedAt === 'string'
          ? raw.lastProxyCheckedAt
          : null,
      proxyDriftWarning:
        typeof raw.proxyDriftWarning === 'string'
          ? raw.proxyDriftWarning
          : null,
      conversationsQueryId:
        typeof raw.conversationsQueryId === 'string'
          ? raw.conversationsQueryId
          : null,
      messagesQueryId:
        typeof raw.messagesQueryId === 'string' ? raw.messagesQueryId : null,
      vanityUrlByMailboxUrn: rawVanityMap,
      dailySendLimit: this.clampDailySendLimit(
        typeof raw.dailySendLimit === 'number' ? raw.dailySendLimit : undefined,
      ),
      hourlySendLimit: this.clampHourlySendLimit(
        typeof raw.hourlySendLimit === 'number'
          ? raw.hourlySendLimit
          : undefined,
      ),
      dailyNewConversationLimit: this.clampDailyNewConversationLimit(
        typeof raw.dailyNewConversationLimit === 'number'
          ? raw.dailyNewConversationLimit
          : undefined,
      ),
      isWarmupEnabled:
        typeof raw.isWarmupEnabled === 'boolean' ? raw.isWarmupEnabled : true,
      pollIntervalMinutes: this.clampPollIntervalMinutes(
        typeof raw.pollIntervalMinutes === 'number'
          ? raw.pollIntervalMinutes
          : undefined,
      ),
      activeHoursEnabled:
        typeof raw.activeHoursEnabled === 'boolean'
          ? raw.activeHoursEnabled
          : true,
      activeHoursStart: this.clampHour(
        typeof raw.activeHoursStart === 'number'
          ? raw.activeHoursStart
          : LINKEDIN_DEFAULT_ACTIVE_HOURS_START,
      ),
      activeHoursEnd: this.clampHour(
        typeof raw.activeHoursEnd === 'number'
          ? raw.activeHoursEnd
          : LINKEDIN_DEFAULT_ACTIVE_HOURS_END,
      ),
      timezone: this.normalizeTimezone(
        typeof raw.timezone === 'string' ? raw.timezone : undefined,
      ),
      nextPollAfter:
        typeof raw.nextPollAfter === 'string' ? raw.nextPollAfter : null,
      lastSyncCursorMs:
        typeof raw.lastSyncCursorMs === 'number' ? raw.lastSyncCursorMs : null,
    };
  }

  buildClientOptions(
    connectedAccount: Pick<
      ConnectedAccountEntity,
      'oidcTokenClaims' | 'workspaceId'
    >,
  ): LinkedInClientOptions {
    const config = this.readConfig(connectedAccount);
    const proxyUrl =
      isDefined(config.encryptedProxyUrl) &&
      isEncryptedString(config.encryptedProxyUrl)
        ? this.decryptSecret(
            config.encryptedProxyUrl,
            connectedAccount.workspaceId,
          )
        : null;

    return {
      userAgent: isNonEmptyString(config.userAgent) ? config.userAgent : null,
      secChUa: isNonEmptyString(config.secChUa) ? config.secChUa : null,
      secChUaPlatform: isNonEmptyString(config.secChUaPlatform)
        ? config.secChUaPlatform
        : null,
      proxyUrl,
      conversationsQueryId: isNonEmptyString(config.conversationsQueryId)
        ? config.conversationsQueryId
        : null,
      messagesQueryId: isNonEmptyString(config.messagesQueryId)
        ? config.messagesQueryId
        : null,
    };
  }

  clampDailySendLimit(value?: number): number {
    return this.clampNumber(
      value ?? LINKEDIN_DEFAULT_DAILY_SEND_LIMIT,
      LINKEDIN_MIN_DAILY_SEND_LIMIT,
      LINKEDIN_MAX_DAILY_SEND_LIMIT,
    );
  }

  clampHourlySendLimit(value?: number): number {
    return this.clampNumber(
      value ?? LINKEDIN_DEFAULT_HOURLY_SEND_LIMIT,
      LINKEDIN_MIN_HOURLY_SEND_LIMIT,
      LINKEDIN_MAX_HOURLY_SEND_LIMIT,
    );
  }

  clampDailyNewConversationLimit(value?: number): number {
    return this.clampNumber(
      value ?? LINKEDIN_DEFAULT_DAILY_NEW_CONVERSATION_LIMIT,
      LINKEDIN_MIN_DAILY_NEW_CONVERSATION_LIMIT,
      LINKEDIN_MAX_DAILY_NEW_CONVERSATION_LIMIT,
    );
  }

  clampPollIntervalMinutes(value?: number): number {
    return this.clampNumber(
      value ?? LINKEDIN_DEFAULT_POLL_INTERVAL_MINUTES,
      LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
      LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
    );
  }

  clampHour(value?: number): number {
    return this.clampNumber(value ?? 0, 0, 23);
  }

  normalizeTimezone(value?: string | null): string {
    const trimmed = value?.trim();

    if (!isNonEmptyString(trimmed)) {
      return LINKEDIN_DEFAULT_TIMEZONE;
    }

    try {
      Intl.DateTimeFormat('en-US', { timeZone: trimmed });

      return trimmed;
    } catch {
      return LINKEDIN_DEFAULT_TIMEZONE;
    }
  }

  private clampNumber(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Math.round(value)));
  }
}
