import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { ConnectedAccountProvider } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { LightIconButton } from 'twenty-ui/components/input';
import { IconRefresh } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme';

import { MessageChannelLogo } from '@/activities/emails/components/MessageChannelLogo';
import { useChatThreadTitle } from '@/activities/emails/hooks/useChatThreadTitle';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { useTriggerLinkedInChannelSync } from '@/settings/accounts/hooks/useTriggerLinkedInChannelSync';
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
  const { channels } = useMyMessageChannels();
  const { triggerLinkedInChannelSync, loading: syncing } =
    useTriggerLinkedInChannelSync();
  const { enqueueToast } = useToast();

  const isLinkedInChannel =
    channel.provider === ConnectedAccountProvider.LINKEDIN;
  const linkedInChannel = isLinkedInChannel
    ? channels.find(
        (item) =>
          item.connectedAccount?.provider === ConnectedAccountProvider.LINKEDIN,
      )
    : undefined;

  const handleSyncLinkedIn = async () => {
    if (!isDefined(linkedInChannel)) {
      return;
    }

    const result = await triggerLinkedInChannelSync(linkedInChannel.id);

    if (result.data?.triggerLinkedInChannelSync) {
      enqueueToast({
        status: 'success',
        children: t`LinkedIn sync queued`,
      });
    }
  };

  return (
    <StyledTitleRow>
      <HeaderIdentifier
        icon={<MessageChannelLogo channel={channel} />}
        title={title ?? ''}
      />
      {isLinkedInChannel && isDefined(linkedInChannel) ? (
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
