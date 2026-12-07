import { useLingui } from '@lingui/react/macro';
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
  const hasAuthFailure = isDefined(connectedAccount?.authFailedAt);

  if (hasAuthFailure) {
    return (
      <Tooltip
        content={t`Authentication failed`}
        description={t`Check your SMTP/IMAP/CalDAV credentials and save again to reconnect.`}
      >
        <Status color="red">{t`Auth failed`}</Status>
      </Tooltip>
    );
  }

  const configuredProtocols = [
    ...(hasSmtp ? ['SMTP'] : []),
    ...(hasImap ? ['IMAP'] : []),
    ...(hasCaldav ? ['CalDAV'] : []),
  ];

  if (configuredProtocols.length >= 2) {
    return <Status color="green">{configuredProtocols.join(' · ')}</Status>;
  }

  if (hasSmtp) {
    return (
      <Tooltip
        content={t`Outbound only`}
        description={t`SMTP is configured for sending. Add IMAP settings to sync incoming mail.`}
      >
        <Status color="blue">{t`SMTP only`}</Status>
      </Tooltip>
    );
  }

  if (hasImap) {
    return (
      <Tooltip
        content={t`Inbound only`}
        description={t`IMAP is configured for receiving. Add SMTP settings to send emails and campaigns.`}
      >
        <Status color="blue">{t`IMAP only`}</Status>
      </Tooltip>
    );
  }

  if (hasCaldav) {
    return (
      <Tooltip
        content={t`Calendar only`}
        description={t`CalDAV is configured for calendar sync. Add SMTP or IMAP settings to send or receive mail.`}
      >
        <Status color="blue">{t`CalDAV only`}</Status>
      </Tooltip>
    );
  }

  return <Status color="orange">{t`Not configured`}</Status>;
};
