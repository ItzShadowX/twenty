import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';

import { isNonEmptyString } from '@sniptt/guards';
import { UserInputError } from 'src/engine/core-modules/graphql/utils/graphql-errors.util';
import { ConnectionParametersInput } from 'src/engine/core-modules/imap-smtp-caldav-connection/dtos/imap-smtp-caldav-connection.input';
import { connectionParametersUpdateSchema } from 'src/engine/core-modules/imap-smtp-caldav-connection/schemas/connection-parameters-update.schema';
import { connectionParametersSchema } from 'src/engine/core-modules/imap-smtp-caldav-connection/schemas/connection-parameters.schema';
import { type PlaintextConnectionParameters } from 'src/engine/core-modules/imap-smtp-caldav-connection/types/imap-smtp-caldav-connection.type';
import { SecureHttpClientService } from 'src/engine/core-modules/secure-http-client/secure-http-client.service';

@Injectable()
export class ImapSmtpCaldavValidatorService {
  constructor(
    private readonly secureHttpClientService: SecureHttpClientService,
  ) {}

  async validateProtocolConnectionParams({
    params,
    existingProtocolParams,
  }: {
    params: ConnectionParametersInput;
    // The caller decrypts the at-rest params before calling us so we work
    // exclusively with plaintext passwords (either a new one supplied by
    // the user or the previously decrypted existing one).
    existingProtocolParams: PlaintextConnectionParameters | null;
  }): Promise<PlaintextConnectionParameters> {
    if (!params) {
      throw new UserInputError('Protocol connection parameters are required', {
        userFriendlyMessage: msg`Please provide connection details to configure your email account.`,
      });
    }

    const schema = existingProtocolParams
      ? connectionParametersUpdateSchema
      : connectionParametersSchema;

    const result = schema.safeParse(params);

    if (!result.success) {
      const errorMessages = result.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join(', ');

      throw new UserInputError(
        `Protocol connection validation failed: ${errorMessages}`,
        {
          userFriendlyMessage: msg`Please check your connection settings. Make sure the server host, port, and password are correct.`,
        },
      );
    }

    const validated = result.data;

    try {
      await this.secureHttpClientService.getValidatedHost(validated.host);
    } catch {
      throw new UserInputError(
        'Connection to private or internal network addresses is not allowed',
        {
          userFriendlyMessage: msg`The server address you entered is not allowed. Please use a public server address.`,
        },
      );
    }

    const hasNewPassword = isNonEmptyString(validated.password);
    const normalizedNewHost = validated.host.trim().toLowerCase();
    const normalizedExistingHost =
      existingProtocolParams?.host.trim().toLowerCase() ?? null;
    const normalizedNewUsername = validated.username?.trim() ?? '';
    const normalizedExistingUsername =
      existingProtocolParams?.username?.trim() ?? '';
    const normalizedNewSecurity = validated.connectionSecurity ?? null;
    const normalizedExistingSecurity =
      existingProtocolParams?.connectionSecurity ?? null;

    const endpointOrSecurityChanged =
      existingProtocolParams !== null &&
      (normalizedNewHost !== normalizedExistingHost ||
        validated.port !== existingProtocolParams.port ||
        normalizedNewUsername !== normalizedExistingUsername ||
        normalizedNewSecurity !== normalizedExistingSecurity);

    if (!hasNewPassword && endpointOrSecurityChanged) {
      throw new UserInputError(
        'Password must be re-entered when changing server host, port, username, or security settings',
        {
          userFriendlyMessage: msg`Please re-enter the password when changing the server host, port, username, or connection security.`,
        },
      );
    }

    const password = hasNewPassword
      ? validated.password
      : (existingProtocolParams?.password ?? null);

    if (!isNonEmptyString(password)) {
      throw new UserInputError(
        'Password is required — no existing password found',
        {
          userFriendlyMessage: msg`Please provide a password for this connection.`,
        },
      );
    }

    return { ...validated, password };
  }
}
