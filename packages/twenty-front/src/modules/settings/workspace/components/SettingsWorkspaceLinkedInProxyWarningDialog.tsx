import { useLingui } from '@lingui/react/macro';

import { ConfirmationDialog } from '@/ui/layout/dialog/components/ConfirmationDialog';

type SettingsWorkspaceLinkedInProxyWarningDialogProps = {
  dialogId: string;
  onConfirm: () => void;
  onClose: () => void;
};

export const SettingsWorkspaceLinkedInProxyWarningDialog = ({
  dialogId,
  onConfirm,
  onClose,
}: SettingsWorkspaceLinkedInProxyWarningDialogProps) => {
  const { t } = useLingui();

  return (
    <ConfirmationDialog
      dialogId={dialogId}
      title={t`Set up a proxy first?`}
      subtitle={t`Without a proxy, Twenty signs in from your server's IP. LinkedIn often flags that with a security checkpoint.`}
      onConfirmClick={onConfirm}
      onClose={onClose}
      confirmButtonText={t`Sign in without a proxy`}
      confirmButtonColor="danger"
    />
  );
};
