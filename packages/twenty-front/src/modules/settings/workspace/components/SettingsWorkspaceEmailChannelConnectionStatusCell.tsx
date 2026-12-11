import { useLingui } from '@lingui/react/macro';
import { MessageChannelSyncStatus } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Status } from 'twenty-ui/primitives/data-display';
import { Tooltip } from 'twenty-ui/primitives/surfaces';

import { type MessageChannel } from '@/accounts/types/MessageChannel';

type SettingsWorkspaceEmailChannelConnectionStatusCellProps = {
  item: MessageChannel;
};

export const SettingsWorkspaceEmailChannelConnectionStatusCell = ({
  item,
}: SettingsWorkspaceEmailChannelConnectionStatusCellProps) => {
  const { t } = useLingui();
  const connectedAccount = item.connectedAccount;
  const hasSmtp = isDefined(connectedAccount?.connectionParameters?.SMTP);
  const hasImap = isDefined(connectedAccount?.connectionParameters?.IMAP);
  const hasCaldav = isDefined(connectedAccount?.connectionParameters?.CALDAV);
  const hasSyncFailure =
    item.syncStatus === MessageChannelSyncStatus.FAILED_UNKNOWN ||
    item.syncStatus ===
      MessageChannelSyncStatus.FAILED_INSUFFICIENT_PERMISSIONS;

  const configuredProtocols = [
    ...(hasSmtp ? ['SMTP'] : []),
    ...(hasImap ? ['IMAP'] : []),
    ...(hasCaldav ? ['CalDAV'] : []),
  ].join(' · ');

  if (isDefined(connectedAccount?.authFailedAt)) {
    return (
      <Tooltip
        content={t`Sign-in failed`}
        description={t`Check the server credentials and save again.`}
      >
        <Status color="red">{t`Needs attention`}</Status>
      </Tooltip>
    );
  }

  if (hasImap && hasSyncFailure) {
    return (
      <Tooltip
        content={t`Inbox sync failed`}
        description={t`Open the channel to check its IMAP settings.`}
      >
        <Status color="red">{t`Needs attention`}</Status>
      </Tooltip>
    );
  }

  if (hasImap && !item.isSyncEnabled) {
    return (
      <Tooltip
        content={t`Inbox sync is paused`}
        description={configuredProtocols}
      >
        <Status color="gray">{t`Paused`}</Status>
      </Tooltip>
    );
  }

  if (hasSmtp && hasImap) {
    return (
      <Tooltip
        content={t`Sending and receiving`}
        description={configuredProtocols}
      >
        <Status color="green">{t`Connected`}</Status>
      </Tooltip>
    );
  }

  if (hasSmtp) {
    return (
      <Tooltip
        content={t`Send only`}
        description={t`Add IMAP to sync incoming mail.`}
      >
        <Status color="blue">{t`Send only`}</Status>
      </Tooltip>
    );
  }

  if (hasImap) {
    return (
      <Tooltip
        content={t`Receive only`}
        description={t`Add SMTP to send emails and campaigns.`}
      >
        <Status color="blue">{t`Receive only`}</Status>
      </Tooltip>
    );
  }

  if (hasCaldav) {
    return (
      <Tooltip
        content={t`Calendar only`}
        description={t`Add SMTP or IMAP to send or receive mail.`}
      >
        <Status color="blue">{t`Calendar only`}</Status>
      </Tooltip>
    );
  }

  return <Status color="orange">{t`Not configured`}</Status>;
};
