import { useLingui } from '@lingui/react/macro';
import { useCallback, useState } from 'react';
import { z } from 'zod';

import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';
import { Section } from 'twenty-ui/components/layout';
import { useToast } from 'twenty-ui/components/feedback';

import { useCreateEmailGroupChannel } from '@/settings/accounts/hooks/useCreateEmailGroupChannel';
import { SaveAndCancelButtons } from '@/settings/components/SaveAndCancelButtons/SaveAndCancelButtons';
import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import {
  buildWorkspaceConnectionParametersPayload,
  createInitialWorkspaceSmtpImapFormState,
  isWorkspaceSmtpImapFormValid,
  SettingsWorkspaceEmailChannelSmtpImapForm,
} from '@/settings/workspace/components/SettingsWorkspaceEmailChannelSmtpImapForm';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

export const SettingsAccountsNewEmailGroupChannel = () => {
  const { t } = useLingui();
  const navigate = useNavigateSettings();
  const { enqueueToast } = useToast();
  const { createEmailGroupChannel, loading } = useCreateEmailGroupChannel();

  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [connectionState, setConnectionState] = useState(() =>
    createInitialWorkspaceSmtpImapFormState(),
  );

  const isHandleValidEmail = z.email().safeParse(handle.trim()).success;
  const isConnectionValid = isWorkspaceSmtpImapFormValid(connectionState);
  const canSave = isHandleValidEmail && isConnectionValid && !loading;

  const handleSave = useCallback(async () => {
    const trimmedDisplayName = displayName.trim();
    const connectionParameters =
      buildWorkspaceConnectionParametersPayload(connectionState);

    try {
      const result = await createEmailGroupChannel({
        handle: handle.trim(),
        displayName:
          trimmedDisplayName.length > 0 ? trimmedDisplayName : undefined,
        connectionParameters,
      });
      const messageChannelId =
        result.data?.createEmailGroupChannel.messageChannel.id;

      if (messageChannelId) {
        enqueueToast({
          status: 'success',
          children: t`Email channel connected`,
        });
        navigate(SettingsPath.EmailGroupChannelDetail, {
          messageChannelId,
        });
      }
    } catch {
      // Error toast is already displayed by useCreateEmailGroupChannel
    }
  }, [
    connectionState,
    createEmailGroupChannel,
    displayName,
    enqueueToast,
    handle,
    navigate,
    t,
  ]);

  return (
    <SettingsPageLayout
      title={t`New Email Channel`}
      links={[
        {
          children: t`Workspace`,
          href: getSettingsPath(SettingsPath.General),
        },
        {
          children: t(SETTINGS_COMMUNICATION_PAGE.label),
          href: getSettingsPath(SettingsPath.WorkspaceCommunications),
        },
        { children: t`New Email Channel` },
      ]}
      actionButton={
        <SaveAndCancelButtons
          isSaveDisabled={!canSave}
          isCancelDisabled={loading}
          isLoading={loading}
          onCancel={() => navigate(SettingsPath.WorkspaceCommunications)}
          onSave={handleSave}
        />
      }
    >
      <SettingsPageContainer>
        <Section.Root>
          <Section.Header
            title={t`Email Address`}
            description={t`The shared workspace email address connected through your own SMTP, IMAP, and CalDAV servers.`}
          />
          <SettingsTextInput
            instanceId="email-group-source"
            label={t`Email Address`}
            placeholder="support@mycompany.com"
            value={handle}
            onChange={setHandle}
            disabled={loading}
            fullWidth
          />
        </Section.Root>
        <Section.Root>
          <Section.Header
            title={t`Sender Name`}
            description={t`The name recipients see next to your address in their inbox, instead of the address alone.`}
          />
          <SettingsTextInput
            instanceId="email-group-display-name"
            label={t`Sender Name`}
            placeholder={t`Support Team`}
            value={displayName}
            maxLength={255}
            onChange={setDisplayName}
            disabled={loading}
            fullWidth
          />
        </Section.Root>
        <SettingsWorkspaceEmailChannelSmtpImapForm
          value={connectionState}
          onChange={setConnectionState}
          disabled={loading}
        />
      </SettingsPageContainer>
    </SettingsPageLayout>
  );
};
