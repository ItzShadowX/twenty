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
  const hasAuthFailure = isDefined(connectedAccount?.authFailedAt);

  if (hasAuthFailure) {
    return (
      <Tooltip
        content={t`Authentication failed`}
        description={t`Check your SMTP/IMAP credentials and save again to reconnect.`}
      >
        <Status color="red">{t`Auth failed`}</Status>
      </Tooltip>
    );
  }

  if (hasSmtp && hasImap) {
    return <Status color="green">{t`SMTP · IMAP`}</Status>;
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

  return <Status color="orange">{t`Not configured`}</Status>;
};
