import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { PermissionFlagType } from 'twenty-shared/constants';
import { ConnectedAccountProvider } from 'twenty-shared/types';
import { useToast } from 'twenty-ui/components/feedback';
import { LightIconButton } from 'twenty-ui/components/input';
import { IconRefresh } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme';

import { MessageChannelLogo } from '@/activities/emails/components/MessageChannelLogo';
import { useChatThreadTitle } from '@/activities/emails/hooks/useChatThreadTitle';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { useTriggerLinkedInChannelSync } from '@/settings/accounts/hooks/useTriggerLinkedInChannelSync';
import { useHasPermissionFlag } from '@/settings/roles/hooks/useHasPermissionFlag';
import { HeaderIdentifier } from '@/ui/layout/page/components/HeaderIdentifier';
import { type TimelineThreadChannel } from '~/generated/graphql';

const StyledTitleRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  min-width: 0;
`;

type ChatThreadSidePanelTitleProps = {
  messageThreadId: string;
  channel: TimelineThreadChannel;
};

export const ChatThreadSidePanelTitle = ({
  messageThreadId,
  channel,
}: ChatThreadSidePanelTitleProps) => {
  const { t } = useLingui();
  const title = useChatThreadTitle(messageThreadId);
  const canManageWorkspace = useHasPermissionFlag(PermissionFlagType.WORKSPACE);
  const isLinkedInChannel =
    channel.provider === ConnectedAccountProvider.LINKEDIN;
  const { channels } = useMyMessageChannels(undefined, {
    skip: !isLinkedInChannel || !canManageWorkspace,
  });
  const { triggerLinkedInChannelSync, loading: syncing } =
    useTriggerLinkedInChannelSync();
  const { enqueueToast } = useToast();

  const linkedInChannels = isLinkedInChannel
    ? channels.filter(
        (item) =>
          item.connectedAccount?.provider ===
            ConnectedAccountProvider.LINKEDIN && item.isSyncEnabled,
      )
    : [];

  const handleSyncLinkedIn = async () => {
    if (linkedInChannels.length === 0) {
      return;
    }

    try {
      const results = await Promise.all(
        linkedInChannels.map((item) => triggerLinkedInChannelSync(item.id)),
      );

      if (results.some((result) => result.data?.triggerLinkedInChannelSync)) {
        enqueueToast({
          status: 'success',
          children: t`LinkedIn sync queued`,
        });
      }
    } catch {
      // Error toast is already displayed by useTriggerLinkedInChannelSync
    }
  };

  return (
    <StyledTitleRow>
      <HeaderIdentifier
        icon={<MessageChannelLogo channel={channel} />}
        title={title ?? ''}
      />
      {isLinkedInChannel &&
      canManageWorkspace &&
      linkedInChannels.length > 0 ? (
        <LightIconButton
          aria-label={t`Sync LinkedIn messages now`}
          emphasis="subtle"
          size="sm"
          disabled={syncing}
          title={t`Sync LinkedIn messages now`}
          onClick={handleSyncLinkedIn}
        >
          <IconRefresh />
        </LightIconButton>
      ) : null}
    </StyledTitleRow>
  );
};
