import { Injectable } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isDefined, isPlainObject } from 'twenty-shared/utils';

import { type EncryptedString } from 'src/engine/core-modules/secret-encryption/branded-strings/encrypted-string.type';
import { isEncryptedString } from 'src/engine/core-modules/secret-encryption/branded-strings/is-encrypted-string.util';
import { type PlaintextString } from 'src/engine/core-modules/secret-encryption/branded-strings/plaintext-string.type';
import { SecretEncryptionService } from 'src/engine/core-modules/secret-encryption/secret-encryption.service';
import { type ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import {
  LINKEDIN_DEFAULT_DAILY_SEND_LIMIT,
  LINKEDIN_DEFAULT_POLL_INTERVAL_MINUTES,
  LINKEDIN_MAX_DAILY_SEND_LIMIT,
  LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
  LINKEDIN_MIN_DAILY_SEND_LIMIT,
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
  ) {}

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
    >,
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

    return {
      liAt: this.decryptSecret(
        connectedAccount.accessToken,
        connectedAccount.workspaceId,
      ),
      jsessionId: this.decryptSecret(
        connectedAccount.refreshToken,
        connectedAccount.workspaceId,
      ),
    };
  }

  readConfig(
    connectedAccount: Pick<ConnectedAccountEntity, 'oidcTokenClaims'>,
  ): LinkedInChannelConfig {
    const raw = isPlainObject(connectedAccount.oidcTokenClaims)
      ? connectedAccount.oidcTokenClaims
      : {};

    const dailySendLimit = this.clampNumber(
      typeof raw.dailySendLimit === 'number'
        ? raw.dailySendLimit
        : LINKEDIN_DEFAULT_DAILY_SEND_LIMIT,
      LINKEDIN_MIN_DAILY_SEND_LIMIT,
      LINKEDIN_MAX_DAILY_SEND_LIMIT,
    );
    const pollIntervalMinutes = this.clampNumber(
      typeof raw.pollIntervalMinutes === 'number'
        ? raw.pollIntervalMinutes
        : LINKEDIN_DEFAULT_POLL_INTERVAL_MINUTES,
      LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
      LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
    );

    return {
      userAgent: typeof raw.userAgent === 'string' ? raw.userAgent : null,
      encryptedProxyUrl:
        typeof raw.encryptedProxyUrl === 'string' &&
        isEncryptedString(raw.encryptedProxyUrl)
          ? raw.encryptedProxyUrl
          : null,
      proxyHostDisplay:
        typeof raw.proxyHostDisplay === 'string' ? raw.proxyHostDisplay : null,
      dailySendLimit,
      pollIntervalMinutes,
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
      proxyUrl,
    };
  }

  clampDailySendLimit(value?: number): number {
    return this.clampNumber(
      value ?? LINKEDIN_DEFAULT_DAILY_SEND_LIMIT,
      LINKEDIN_MIN_DAILY_SEND_LIMIT,
      LINKEDIN_MAX_DAILY_SEND_LIMIT,
    );
  }

  clampPollIntervalMinutes(value?: number): number {
    return this.clampNumber(
      value ?? LINKEDIN_DEFAULT_POLL_INTERVAL_MINUTES,
      LINKEDIN_MIN_POLL_INTERVAL_MINUTES,
      LINKEDIN_MAX_POLL_INTERVAL_MINUTES,
    );
  }

  private clampNumber(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Math.round(value)));
  }
}
