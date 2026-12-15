import { useMutation } from '@apollo/client/react';
import { styled } from '@linaria/react';
import {
  type MessageChannelContactAutoCreationPolicy,
  MessageChannelType,
  type MessageFolderImportPolicy,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import { IconBriefcase, IconRefresh, IconUsers } from 'twenty-ui/icon';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { type MessageChannel } from '@/accounts/types/MessageChannel';
import { SettingsAccountsMessageAutoCreationCard } from '@/settings/accounts/components/SettingsAccountsMessageAutoCreationCard';
import { SettingsAccountsMessageFolderCard } from '@/settings/accounts/components/SettingsAccountsMessageFolderCard';
import { SettingsAccountsMessageVisibilityCard } from '@/settings/accounts/components/SettingsAccountsMessageVisibilityCard';
import { UPDATE_MESSAGE_CHANNEL } from '@/settings/accounts/graphql/mutations/updateMessageChannel';
import { useChannelVisibilityDescription } from '@/settings/accounts/hooks/useChannelVisibilityDescription';
import { SettingsOptionCardContentSwitch } from '@/settings/components/SettingsOptions/SettingsOptionCardContentSwitch';
import { useCommunicationRotationGroupMutations } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroupMutations';
import { type MessageChannelVisibility } from '~/generated-metadata/graphql';
import { useLingui } from '@lingui/react/macro';

type SettingsAccountsMessageChannelDetailsProps = {
  messageChannel: Pick<
    MessageChannel,
    | 'id'
    | 'visibility'
    | 'contactAutoCreationPolicy'
    | 'excludeNonProfessionalEmails'
    | 'excludeGroupEmails'
    | 'isSyncEnabled'
    | 'messageFolderImportPolicy'
    | 'type'
  > & {
    connectedAccount?: MessageChannel['connectedAccount'];
  };
};

type MessageChannelUpdateInput = Partial<{
  visibility: MessageChannelVisibility;
  contactAutoCreationPolicy: MessageChannelContactAutoCreationPolicy;
  excludeGroupEmails: boolean;
  excludeNonProfessionalEmails: boolean;
  messageFolderImportPolicy: MessageFolderImportPolicy;
}>;

const StyledDetailsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[6]};
`;

export const SettingsAccountsMessageChannelDetails = ({
  messageChannel,
}: SettingsAccountsMessageChannelDetailsProps) => {
  const { t } = useLingui();
  const { enqueueToast } = useToast();
  const isGroupMailbox = messageChannel.type === MessageChannelType.EMAIL_GROUP;
  const visibilityDescription = useChannelVisibilityDescription({
    channelKind: 'message',
    shouldSkipQuery: isGroupMailbox,
  });
  const [updateMessageChannel] = useMutation(UPDATE_MESSAGE_CHANNEL);
  const { updateConnectedAccountRotationOptIn, updatingOptIn } =
    useCommunicationRotationGroupMutations();

  const updateChannel = (update: MessageChannelUpdateInput) => {
    updateMessageChannel({
      variables: { input: { id: messageChannel.id, update } },
    });
  };

  const handleVisibilityChange = (value: MessageChannelVisibility) => {
    updateChannel({ visibility: value });
  };

  const handleContactAutoCreationChange = (
    value: MessageChannelContactAutoCreationPolicy,
  ) => {
    updateChannel({ contactAutoCreationPolicy: value });
  };

  const handleIsGroupEmailExcludedToggle = (value: boolean) => {
    updateChannel({ excludeGroupEmails: value });
  };

  const handleIsNonProfessionalEmailExcludedToggle = (value: boolean) => {
    updateChannel({ excludeNonProfessionalEmails: value });
  };

  const handleMessageFolderImportPolicyChange = (
    value: MessageFolderImportPolicy,
  ) => {
    updateChannel({ messageFolderImportPolicy: value });
  };

  const allowWorkspaceRotation =
    messageChannel.connectedAccount?.allowWorkspaceRotation ?? false;

  const handleAllowWorkspaceRotationToggle = async () => {
    const connectedAccountId = messageChannel.connectedAccount?.id;

    if (!isDefined(connectedAccountId)) {
      return;
    }

    try {
      await updateConnectedAccountRotationOptIn(
        connectedAccountId,
        !allowWorkspaceRotation,
      );
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to update workspace rotation setting`,
      });
    }
  };

  const supportsFolderImportPolicy =
    messageChannel.type === MessageChannelType.EMAIL ||
    (messageChannel.type === MessageChannelType.EMAIL_GROUP &&
      isDefined(messageChannel.connectedAccount?.connectionParameters?.IMAP));

  return (
    <StyledDetailsContainer>
      {supportsFolderImportPolicy && (
        <Section.Root>
          <Section.Header
            title={t`Import`}
            description={t`Emails from the blocklist will be ignored. Manage blocklist on the "Accounts" setting page.`}
          />
          <SettingsAccountsMessageFolderCard
            onChange={handleMessageFolderImportPolicyChange}
            value={messageChannel.messageFolderImportPolicy}
          />
        </Section.Root>
      )}
      {!isGroupMailbox && (
        <Section.Root>
          <Section.Header
            title={t`Visibility`}
            description={visibilityDescription}
          />
          <SettingsAccountsMessageVisibilityCard
            value={messageChannel.visibility}
            onChange={handleVisibilityChange}
          />
        </Section.Root>
      )}
      <Section.Root>
        <Section.Header
          title={t`Contact auto-creation`}
          description={t`Automatically create People records when receiving or sending emails`}
        />
        <SettingsAccountsMessageAutoCreationCard
          value={messageChannel.contactAutoCreationPolicy}
          onChange={handleContactAutoCreationChange}
        />
      </Section.Root>
      <Section.Root>
        <Section.Header
          title={t`Options`}
          description={t`Configure what emails should get synced`}
        />
        <Card.Root>
          <SettingsOptionCardContentSwitch
            Icon={IconUsers}
            title={t`Exclude group emails`}
            description={t`Don't import emails from team@ support@ noreply@...`}
            divider
            checked={messageChannel.excludeGroupEmails}
            onChange={() =>
              handleIsGroupEmailExcludedToggle(
                !messageChannel.excludeGroupEmails,
              )
            }
          />
          <SettingsOptionCardContentSwitch
            Icon={IconBriefcase}
            title={t`Exclude non-professional emails`}
            description={t`Don't create contacts from/to Gmail, Outlook emails`}
            divider={
              !isGroupMailbox && isDefined(messageChannel.connectedAccount)
            }
            checked={messageChannel.excludeNonProfessionalEmails}
            onChange={() => {
              handleIsNonProfessionalEmailExcludedToggle(
                !messageChannel.excludeNonProfessionalEmails,
              );
            }}
          />
          {!isGroupMailbox && isDefined(messageChannel.connectedAccount) && (
            <SettingsOptionCardContentSwitch
              Icon={IconRefresh}
              title={t`Allow workspace rotation`}
              description={t`Allow admins to include this personal inbox in workspace rotation groups for outbound campaigns and workflows`}
              checked={allowWorkspaceRotation}
              disabled={updatingOptIn}
              onChange={() => {
                void handleAllowWorkspaceRotationToggle();
              }}
            />
          )}
        </Card.Root>
      </Section.Root>
    </StyledDetailsContainer>
  );
};
