import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { IconTrash } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { themeCssVariables } from 'twenty-ui/theme';

import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsSkeletonLoader } from '@/settings/components/SettingsSkeletonLoader';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import {
  type RotationGroupFormState,
  SettingsCommunicationRotationGroupForm,
} from '@/settings/workspace/rotation-groups/components/SettingsCommunicationRotationGroupForm';
import { useCommunicationRotationGroupMutations } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroupMutations';
import { useCommunicationRotationGroup } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroups';
import { type CommunicationRotationGroup } from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';
import { ConfirmationDialog } from '@/ui/layout/dialog/components/ConfirmationDialog';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';
import { NotFound } from '~/pages/not-found/NotFound';

const DELETE_ROTATION_GROUP_MODAL_ID = 'delete-communication-rotation-group-modal';

const StyledSaveRow = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-top: ${themeCssVariables.spacing[2]};
`;

const toFormState = (
  group: CommunicationRotationGroup,
): RotationGroupFormState => ({
  name: group.name,
  description: group.description ?? '',
  strategy: group.strategy,
  stickyPerRecipient: group.stickyPerRecipient,
  failoverEnabled: group.failoverEnabled,
  isActive: group.isActive,
  members: group.members.map((member) => ({
    messageChannelId: member.messageChannelId,
    dailySendCapOverride: member.dailySendCapOverride,
    isEnabled: member.isEnabled,
  })),
});

export const SettingsWorkspaceRotationGroupDetail = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { rotationGroupId } = useParams<{ rotationGroupId: string }>();
  const { rotationGroup, loading, refetch } =
    useCommunicationRotationGroup(rotationGroupId);
  const { updateRotationGroup, deleteRotationGroup, updating, deleting } =
    useCommunicationRotationGroupMutations();
  const { openDialog } = useDialog();
  const { enqueueToast } = useToast();

  const [formState, setFormState] = useState<RotationGroupFormState | null>(
    null,
  );
  const [loadedGroupId, setLoadedGroupId] = useState<string | null>(null);

  useEffect(() => {
    if (isDefined(rotationGroup) && loadedGroupId !== rotationGroup.id) {
      setLoadedGroupId(rotationGroup.id);
      setFormState(toFormState(rotationGroup));
    }
  }, [rotationGroup, loadedGroupId]);

  const existingMembersByChannelId = useMemo(
    () =>
      Object.fromEntries(
        (rotationGroup?.members ?? []).map((member) => [
          member.messageChannelId,
          member,
        ]),
      ),
    [rotationGroup],
  );

  if (loading) {
    return <SettingsSkeletonLoader />;
  }

  if (!isDefined(rotationGroup)) {
    return <NotFound />;
  }

  const effectiveFormState = formState ?? toFormState(rotationGroup);
  const canSave = effectiveFormState.name.trim().length > 0 && !updating;

  const handleSave = async () => {
    try {
      const result = await updateRotationGroup({
        id: rotationGroup.id,
        name: effectiveFormState.name.trim(),
        description: effectiveFormState.description.trim() || null,
        strategy: effectiveFormState.strategy,
        stickyPerRecipient: effectiveFormState.stickyPerRecipient,
        failoverEnabled: effectiveFormState.failoverEnabled,
        isActive: effectiveFormState.isActive,
        members: effectiveFormState.members.map((member, index) => ({
          messageChannelId: member.messageChannelId,
          position: index,
          dailySendCapOverride: member.dailySendCapOverride,
          isEnabled: member.isEnabled,
        })),
      });

      if (isDefined(result.data?.updateCommunicationRotationGroup)) {
        setFormState(
          toFormState(result.data.updateCommunicationRotationGroup),
        );
      }

      await refetch();
      enqueueToast({
        status: 'success',
        children: t`Rotation group saved`,
      });
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to update rotation group`,
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteRotationGroup(rotationGroup.id);
      enqueueToast({
        status: 'success',
        children: t`Rotation group deleted`,
      });
      navigateSettings(SettingsPath.WorkspaceCommunications);
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to delete rotation group`,
      });
    }
  };

  return (
    <SettingsPageLayout
      title={rotationGroup.name}
      links={[
        {
          children: t`Workspace`,
          href: getSettingsPath(SettingsPath.General),
        },
        {
          children: t(SETTINGS_COMMUNICATION_PAGE.label),
          href: getSettingsPath(SettingsPath.WorkspaceCommunications),
        },
        { children: rotationGroup.name },
      ]}
      actionButton={
        <Button
          startIcon={<IconTrash />}
          size="sm"
          disabled={deleting}
          onClick={() => openDialog(DELETE_ROTATION_GROUP_MODAL_ID)}
          variant="outline"
          color="danger"
        >
          {t`Delete`}
        </Button>
      }
    >
      <SettingsPageContainer>
        <SettingsCommunicationRotationGroupForm
          channelKind={rotationGroup.channelKind}
          value={effectiveFormState}
          onChange={setFormState}
          existingMembersByChannelId={existingMembersByChannelId}
          disabled={updating}
          showActiveToggle
        />
        <StyledSaveRow>
          <Button
            variant="solid"
            color="accent"
            size="sm"
            loading={updating}
            disabled={!canSave}
            onClick={handleSave}
          >
            {t`Save changes`}
          </Button>
        </StyledSaveRow>
      </SettingsPageContainer>
      <ConfirmationDialog
        dialogId={DELETE_ROTATION_GROUP_MODAL_ID}
        title={t`Delete rotation group`}
        subtitle={t`Are you sure you want to delete "${rotationGroup.name}"? Workflows or sequences referencing this group will need another sender.`}
        onConfirmClick={handleDelete}
        confirmButtonText={t`Delete`}
        confirmButtonColor="danger"
        loading={deleting}
      />
    </SettingsPageLayout>
  );
};
