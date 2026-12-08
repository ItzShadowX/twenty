import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';
import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';
import { doNotTranslate } from 'twenty-shared/i18n';
import { Section } from 'twenty-ui/components/layout';
import { Button } from 'twenty-ui/primitives/input';
import { MOBILE_VIEWPORT, themeCssVariables } from 'twenty-ui/theme';

import {
  type ConnectionParametersInput,
  type EmailAccountConnectionParameters,
  EmailConnectionSecurity,
} from '~/generated-metadata/graphql';
import { type PublicEmailConnectionParameters } from '@/accounts/types/MessageChannel';
import { Select } from '@/ui/input/components/Select';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';

export type WorkspaceProtocolFormState = {
  host: string;
  port: number;
  username: string;
  password: string;
  connectionSecurity: EmailConnectionSecurity;
};

export type WorkspaceSmtpImapFormState = {
  SMTP: WorkspaceProtocolFormState;
  IMAP: WorkspaceProtocolFormState;
  CALDAV: WorkspaceProtocolFormState;
};

export const createInitialWorkspaceSmtpImapFormState = (
  existing?: PublicEmailConnectionParameters | null,
): WorkspaceSmtpImapFormState => ({
  SMTP: {
    host: existing?.SMTP?.host ?? '',
    port: existing?.SMTP?.port ?? 587,
    username: existing?.SMTP?.username ?? '',
    password: '',
    connectionSecurity:
      existing?.SMTP?.connectionSecurity ?? EmailConnectionSecurity.STARTTLS,
  },
  IMAP: {
    host: existing?.IMAP?.host ?? '',
    port: existing?.IMAP?.port ?? 993,
    username: existing?.IMAP?.username ?? '',
    password: '',
    connectionSecurity:
      existing?.IMAP?.connectionSecurity ?? EmailConnectionSecurity.SSL_TLS,
  },
  CALDAV: {
    host: existing?.CALDAV?.host ?? '',
    port: existing?.CALDAV?.port ?? 443,
    username: existing?.CALDAV?.username ?? '',
    password: '',
    connectionSecurity:
      existing?.CALDAV?.connectionSecurity ?? EmailConnectionSecurity.SSL_TLS,
  },
});

const didEndpointOrSecurityChange = (
  protocol: WorkspaceProtocolFormState,
  existingProtocol: PublicEmailConnectionParameters['SMTP'] | null | undefined,
): boolean => {
  if (!isDefined(existingProtocol)) {
    return true;
  }

  return (
    protocol.host.trim().toLowerCase() !==
      existingProtocol.host.trim().toLowerCase() ||
    protocol.port !== existingProtocol.port ||
    protocol.username.trim() !== (existingProtocol.username?.trim() ?? '') ||
    protocol.connectionSecurity !==
      (existingProtocol.connectionSecurity ?? EmailConnectionSecurity.SSL_TLS)
  );
};

const isProtocolReady = (
  protocol: WorkspaceProtocolFormState,
  existingProtocol: PublicEmailConnectionParameters['SMTP'] | null | undefined,
): boolean => {
  const hasHost = isNonEmptyString(protocol.host.trim());
  const hasPort =
    Number.isInteger(protocol.port) &&
    protocol.port > 0 &&
    protocol.port <= 65535;
  const canReuseExistingPassword =
    isDefined(existingProtocol) &&
    !didEndpointOrSecurityChange(protocol, existingProtocol);
  const hasPassword =
    canReuseExistingPassword || isNonEmptyString(protocol.password);

  return hasHost && hasPort && hasPassword;
};

const isProtocolPartiallyFilled = (
  protocol: WorkspaceProtocolFormState,
  existingProtocol: PublicEmailConnectionParameters['SMTP'] | null | undefined,
): boolean => {
  const hasAnyInput =
    isNonEmptyString(protocol.host.trim()) ||
    isNonEmptyString(protocol.username.trim()) ||
    isNonEmptyString(protocol.password);

  return hasAnyInput && !isProtocolReady(protocol, existingProtocol);
};

export const isWorkspaceSmtpImapFormValid = (
  state: WorkspaceSmtpImapFormState,
  existing?: PublicEmailConnectionParameters | null,
): boolean => {
  const smtpReady = isProtocolReady(state.SMTP, existing?.SMTP);
  const imapReady = isProtocolReady(state.IMAP, existing?.IMAP);
  const caldavReady = isProtocolReady(state.CALDAV, existing?.CALDAV);

  if (!smtpReady && !imapReady && !caldavReady) {
    return false;
  }

  if (
    isProtocolPartiallyFilled(state.SMTP, existing?.SMTP) ||
    isProtocolPartiallyFilled(state.IMAP, existing?.IMAP) ||
    isProtocolPartiallyFilled(state.CALDAV, existing?.CALDAV)
  ) {
    return false;
  }

  return true;
};

const buildProtocolInput = (
  protocol: WorkspaceProtocolFormState,
  existingProtocol: PublicEmailConnectionParameters['SMTP'] | null | undefined,
): ConnectionParametersInput | undefined => {
  if (!isProtocolReady(protocol, existingProtocol)) {
    return undefined;
  }

  const trimmedUsername = protocol.username.trim();

  return {
    host: protocol.host.trim(),
    port: protocol.port,
    connectionSecurity: protocol.connectionSecurity,
    ...(isNonEmptyString(trimmedUsername) ? { username: trimmedUsername } : {}),
    ...(isNonEmptyString(protocol.password)
      ? { password: protocol.password }
      : {}),
  };
};

export const buildWorkspaceConnectionParametersPayload = (
  state: WorkspaceSmtpImapFormState,
  existing?: PublicEmailConnectionParameters | null,
): EmailAccountConnectionParameters => {
  const smtp = buildProtocolInput(state.SMTP, existing?.SMTP);
  const imap = buildProtocolInput(state.IMAP, existing?.IMAP);
  const caldav = buildProtocolInput(state.CALDAV, existing?.CALDAV);

  return {
    ...(isDefined(smtp) ? { SMTP: smtp } : {}),
    ...(isDefined(imap) ? { IMAP: imap } : {}),
    ...(isDefined(caldav) ? { CALDAV: caldav } : {}),
  };
};

const StyledSectionsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[6]};
`;

const StyledProtocolFields = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledFieldRow = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[3]};

  @media (max-width: ${MOBILE_VIEWPORT}px) {
    flex-direction: column;
  }
`;

const StyledFieldGroup = styled.div`
  flex: 1;
`;

const StyledPasswordFieldContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledChangePasswordRow = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const MASKED_PASSWORD_PLACEHOLDER = '••••••••';

type SettingsWorkspaceEmailChannelSmtpImapFormProps = {
  value: WorkspaceSmtpImapFormState;
  onChange: (next: WorkspaceSmtpImapFormState) => void;
  existing?: PublicEmailConnectionParameters | null;
  disabled?: boolean;
};

export const SettingsWorkspaceEmailChannelSmtpImapForm = ({
  value,
  onChange,
  existing,
  disabled = false,
}: SettingsWorkspaceEmailChannelSmtpImapFormProps) => {
  const { t } = useLingui();
  const [unlockedPasswords, setUnlockedPasswords] = useState<{
    SMTP: boolean;
    IMAP: boolean;
    CALDAV: boolean;
  }>({
    SMTP: false,
    IMAP: false,
    CALDAV: false,
  });

  const isPasswordLocked = (protocol: 'SMTP' | 'IMAP' | 'CALDAV') =>
    isDefined(existing?.[protocol]) &&
    !unlockedPasswords[protocol] &&
    !didEndpointOrSecurityChange(value[protocol], existing?.[protocol]);

  const canRelockPassword = (protocol: 'SMTP' | 'IMAP' | 'CALDAV') =>
    isDefined(existing?.[protocol]) &&
    unlockedPasswords[protocol] &&
    !didEndpointOrSecurityChange(value[protocol], existing?.[protocol]);

  const updateProtocol = (
    protocol: 'SMTP' | 'IMAP' | 'CALDAV',
    patch: Partial<WorkspaceProtocolFormState>,
  ) => {
    onChange({
      ...value,
      [protocol]: {
        ...value[protocol],
        ...patch,
      },
    });
  };

  const securityOptions = [
    { label: t`None`, value: EmailConnectionSecurity.NONE },
    {
      label: doNotTranslate('STARTTLS'),
      value: EmailConnectionSecurity.STARTTLS,
    },
    {
      label: doNotTranslate('SSL/TLS'),
      value: EmailConnectionSecurity.SSL_TLS,
    },
  ];

  return (
    <StyledSectionsContainer>
      <Section.Root>
        <Section.Header
          title={t`SMTP Configuration`}
          description={t`Configure your workspace SMTP server to send shared-inbox replies, workflow emails, and campaigns. Leave blank if you only want to receive mail.`}
        />
        <StyledProtocolFields>
          <SettingsTextInput
            instanceId="workspace-email-channel-smtp-host"
            label={t`SMTP Server`}
            placeholder={doNotTranslate('smtp.example.com')}
            value={value.SMTP.host}
            onChange={(host) => updateProtocol('SMTP', { host })}
            disabled={disabled}
            fullWidth
          />
          <SettingsTextInput
            instanceId="workspace-email-channel-smtp-username"
            ignorePasswordManagers
            label={t`SMTP Username (Optional)`}
            placeholder="support@mycompany.com"
            value={value.SMTP.username}
            onChange={(username) => updateProtocol('SMTP', { username })}
            disabled={disabled}
            fullWidth
          />
          <StyledPasswordFieldContainer>
            <SettingsTextInput
              instanceId="workspace-email-channel-smtp-password"
              label={t`SMTP Password`}
              placeholder={
                isPasswordLocked('SMTP') ? MASKED_PASSWORD_PLACEHOLDER : ''
              }
              type={isPasswordLocked('SMTP') ? 'text' : 'password'}
              autoComplete="new-password"
              ignorePasswordManagers
              value={value.SMTP.password}
              onChange={(password) => updateProtocol('SMTP', { password })}
              disabled={disabled || isPasswordLocked('SMTP')}
              fullWidth
            />
            {isPasswordLocked('SMTP') && !disabled && (
              <StyledChangePasswordRow>
                <Button
                  variant="link"
                  onClick={() =>
                    setUnlockedPasswords((prev) => ({ ...prev, SMTP: true }))
                  }
                >
                  {t`Change password`}
                </Button>
              </StyledChangePasswordRow>
            )}
            {canRelockPassword('SMTP') && !disabled && (
              <StyledChangePasswordRow>
                <Button
                  variant="link"
                  onClick={() => {
                    setUnlockedPasswords((prev) => ({ ...prev, SMTP: false }));
                    updateProtocol('SMTP', { password: '' });
                  }}
                >
                  {t`Keep existing password`}
                </Button>
              </StyledChangePasswordRow>
            )}
          </StyledPasswordFieldContainer>
          <StyledFieldRow>
            <StyledFieldGroup>
              <SettingsTextInput
                instanceId="workspace-email-channel-smtp-port"
                label={t`SMTP Port`}
                type="number"
                placeholder="587"
                value={value.SMTP.port || ''}
                onChange={(portValue) =>
                  updateProtocol('SMTP', { port: Number(portValue) })
                }
                disabled={disabled}
                fullWidth
              />
            </StyledFieldGroup>
            <StyledFieldGroup>
              <Select
                label={t`SMTP Connection security`}
                options={securityOptions}
                value={value.SMTP.connectionSecurity}
                onChange={(connectionSecurity) =>
                  updateProtocol('SMTP', { connectionSecurity })
                }
                dropdownId="workspace-email-channel-smtp-security-dropdown"
                disabled={disabled}
              />
            </StyledFieldGroup>
          </StyledFieldRow>
        </StyledProtocolFields>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`IMAP Configuration`}
          description={t`Configure your workspace IMAP server to sync incoming and sent emails into Twenty. Leave blank if you only want to send mail.`}
        />
        <StyledProtocolFields>
          <SettingsTextInput
            instanceId="workspace-email-channel-imap-host"
            label={t`IMAP Server`}
            placeholder={doNotTranslate('imap.example.com')}
            value={value.IMAP.host}
            onChange={(host) => updateProtocol('IMAP', { host })}
            disabled={disabled}
            fullWidth
          />
          <SettingsTextInput
            instanceId="workspace-email-channel-imap-username"
            ignorePasswordManagers
            label={t`IMAP Username (Optional)`}
            placeholder="support@mycompany.com"
            value={value.IMAP.username}
            onChange={(username) => updateProtocol('IMAP', { username })}
            disabled={disabled}
            fullWidth
          />
          <StyledPasswordFieldContainer>
            <SettingsTextInput
              instanceId="workspace-email-channel-imap-password"
              label={t`IMAP Password`}
              placeholder={
                isPasswordLocked('IMAP') ? MASKED_PASSWORD_PLACEHOLDER : ''
              }
              type={isPasswordLocked('IMAP') ? 'text' : 'password'}
              autoComplete="new-password"
              ignorePasswordManagers
              value={value.IMAP.password}
              onChange={(password) => updateProtocol('IMAP', { password })}
              disabled={disabled || isPasswordLocked('IMAP')}
              fullWidth
            />
            {isPasswordLocked('IMAP') && !disabled && (
              <StyledChangePasswordRow>
                <Button
                  variant="link"
                  onClick={() =>
                    setUnlockedPasswords((prev) => ({ ...prev, IMAP: true }))
                  }
                >
                  {t`Change password`}
                </Button>
              </StyledChangePasswordRow>
            )}
            {canRelockPassword('IMAP') && !disabled && (
              <StyledChangePasswordRow>
                <Button
                  variant="link"
                  onClick={() => {
                    setUnlockedPasswords((prev) => ({ ...prev, IMAP: false }));
                    updateProtocol('IMAP', { password: '' });
                  }}
                >
                  {t`Keep existing password`}
                </Button>
              </StyledChangePasswordRow>
            )}
          </StyledPasswordFieldContainer>
          <StyledFieldRow>
            <StyledFieldGroup>
              <SettingsTextInput
                instanceId="workspace-email-channel-imap-port"
                label={t`IMAP Port`}
                type="number"
                placeholder="993"
                value={value.IMAP.port || ''}
                onChange={(portValue) =>
                  updateProtocol('IMAP', { port: Number(portValue) })
                }
                disabled={disabled}
                fullWidth
              />
            </StyledFieldGroup>
            <StyledFieldGroup>
              <Select
                label={t`IMAP Connection security`}
                options={securityOptions}
                value={value.IMAP.connectionSecurity}
                onChange={(connectionSecurity) =>
                  updateProtocol('IMAP', { connectionSecurity })
                }
                dropdownId="workspace-email-channel-imap-security-dropdown"
                disabled={disabled}
              />
            </StyledFieldGroup>
          </StyledFieldRow>
        </StyledProtocolFields>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`CalDAV Configuration`}
          description={t`Configure CalDAV settings to sync calendar events for this channel. Leave blank if you don't need calendar sync.`}
        />
        <StyledProtocolFields>
          <SettingsTextInput
            instanceId="workspace-email-channel-caldav-host"
            label={t`CalDAV Server`}
            placeholder={doNotTranslate('caldav.example.com')}
            value={value.CALDAV.host}
            onChange={(host) => updateProtocol('CALDAV', { host })}
            disabled={disabled}
            fullWidth
          />
          <SettingsTextInput
            instanceId="workspace-email-channel-caldav-username"
            ignorePasswordManagers
            label={t`CalDAV Username (Optional)`}
            placeholder="support@mycompany.com"
            value={value.CALDAV.username}
            onChange={(username) => updateProtocol('CALDAV', { username })}
            disabled={disabled}
            fullWidth
          />
          <StyledPasswordFieldContainer>
            <SettingsTextInput
              instanceId="workspace-email-channel-caldav-password"
              label={t`CalDAV Password`}
              placeholder={
                isPasswordLocked('CALDAV') ? MASKED_PASSWORD_PLACEHOLDER : ''
              }
              type={isPasswordLocked('CALDAV') ? 'text' : 'password'}
              autoComplete="new-password"
              ignorePasswordManagers
              value={value.CALDAV.password}
              onChange={(password) => updateProtocol('CALDAV', { password })}
              disabled={disabled || isPasswordLocked('CALDAV')}
              fullWidth
            />
            {isPasswordLocked('CALDAV') && !disabled && (
              <StyledChangePasswordRow>
                <Button
                  variant="link"
                  onClick={() =>
                    setUnlockedPasswords((prev) => ({ ...prev, CALDAV: true }))
                  }
                >
                  {t`Change password`}
                </Button>
              </StyledChangePasswordRow>
            )}
            {canRelockPassword('CALDAV') && !disabled && (
              <StyledChangePasswordRow>
                <Button
                  variant="link"
                  onClick={() => {
                    setUnlockedPasswords((prev) => ({
                      ...prev,
                      CALDAV: false,
                    }));
                    updateProtocol('CALDAV', { password: '' });
                  }}
                >
                  {t`Keep existing password`}
                </Button>
              </StyledChangePasswordRow>
            )}
          </StyledPasswordFieldContainer>
          <StyledFieldRow>
            <StyledFieldGroup>
              <SettingsTextInput
                instanceId="workspace-email-channel-caldav-port"
                label={t`CalDAV Port`}
                type="number"
                placeholder="443"
                value={value.CALDAV.port || ''}
                onChange={(portValue) =>
                  updateProtocol('CALDAV', {
                    port: Number.parseInt(portValue, 10) || 0,
                  })
                }
                disabled={disabled}
                fullWidth
              />
            </StyledFieldGroup>
            <StyledFieldGroup>
              <Select
                label={t`Connection security`}
                fullWidth
                value={value.CALDAV.connectionSecurity}
                options={securityOptions}
                onChange={(connectionSecurity) =>
                  updateProtocol('CALDAV', { connectionSecurity })
                }
                dropdownId="workspace-email-channel-caldav-security-dropdown"
                disabled={disabled}
              />
            </StyledFieldGroup>
          </StyledFieldRow>
        </StyledProtocolFields>
      </Section.Root>
    </StyledSectionsContainer>
  );
};
