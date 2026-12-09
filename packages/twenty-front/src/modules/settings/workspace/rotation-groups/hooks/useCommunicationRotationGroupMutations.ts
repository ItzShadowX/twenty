import { useMutation } from '@apollo/client/react';

import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';
import {
  CLEAR_ROTATION_GROUP_MEMBER_QUARANTINE,
  CREATE_COMMUNICATION_ROTATION_GROUP,
  DELETE_COMMUNICATION_ROTATION_GROUP,
  GET_COMMUNICATION_ROTATION_GROUPS,
  MOVE_CHANNEL_TO_ROTATION_GROUP,
  TOGGLE_ROTATION_GROUP_MEMBER_ENABLED,
  UPDATE_COMMUNICATION_ROTATION_GROUP,
  UPDATE_CONNECTED_ACCOUNT_ROTATION_OPT_IN,
} from '@/settings/workspace/rotation-groups/graphql/communicationRotationGroupOperations';
import {
  type CommunicationRotationGroup,
  type CreateCommunicationRotationGroupInput,
  type UpdateCommunicationRotationGroupInput,
} from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';

export const useCommunicationRotationGroupMutations = () => {
  const [createMutation, { loading: creating }] = useMutation<
    { createCommunicationRotationGroup: CommunicationRotationGroup },
    { input: CreateCommunicationRotationGroupInput }
  >(CREATE_COMMUNICATION_ROTATION_GROUP, {
    refetchQueries: [GET_COMMUNICATION_ROTATION_GROUPS],
  });

  const [updateMutation, { loading: updating }] = useMutation<
    { updateCommunicationRotationGroup: CommunicationRotationGroup },
    { input: UpdateCommunicationRotationGroupInput }
  >(UPDATE_COMMUNICATION_ROTATION_GROUP, {
    refetchQueries: [GET_COMMUNICATION_ROTATION_GROUPS],
  });

  const [deleteMutation, { loading: deleting }] = useMutation<
    { deleteCommunicationRotationGroup: boolean },
    { id: string }
  >(DELETE_COMMUNICATION_ROTATION_GROUP, {
    refetchQueries: [GET_COMMUNICATION_ROTATION_GROUPS],
  });

  const [clearQuarantineMutation, { loading: clearingQuarantine }] =
    useMutation<
      { clearRotationGroupMemberQuarantine: boolean },
      { memberId: string }
    >(CLEAR_ROTATION_GROUP_MEMBER_QUARANTINE, {
      refetchQueries: [GET_COMMUNICATION_ROTATION_GROUPS],
    });

  const [updateOptInMutation, { loading: updatingOptIn }] = useMutation<
    { updateConnectedAccountRotationOptIn: boolean },
    { connectedAccountId: string; allowWorkspaceRotation: boolean }
  >(UPDATE_CONNECTED_ACCOUNT_ROTATION_OPT_IN, {
    refetchQueries: [
      GET_COMMUNICATION_ROTATION_GROUPS,
      GET_MY_MESSAGE_CHANNELS,
    ],
  });

  const [moveChannelMutation, { loading: movingChannel }] = useMutation<
    { moveChannelToRotationGroup: boolean },
    {
      messageChannelId: string;
      targetRotationGroupId?: string | null;
      targetPosition?: number | null;
    }
  >(MOVE_CHANNEL_TO_ROTATION_GROUP, {
    refetchQueries: [GET_COMMUNICATION_ROTATION_GROUPS],
  });

  const [toggleMemberEnabledMutation, { loading: togglingMemberEnabled }] =
    useMutation<
      { toggleRotationGroupMemberEnabled: boolean },
      { memberId: string; isEnabled: boolean }
    >(TOGGLE_ROTATION_GROUP_MEMBER_ENABLED, {
      refetchQueries: [GET_COMMUNICATION_ROTATION_GROUPS],
    });

  return {
    createRotationGroup: (input: CreateCommunicationRotationGroupInput) =>
      createMutation({ variables: { input } }),
    updateRotationGroup: (input: UpdateCommunicationRotationGroupInput) =>
      updateMutation({ variables: { input } }),
    deleteRotationGroup: (id: string) => deleteMutation({ variables: { id } }),
    clearMemberQuarantine: (memberId: string) =>
      clearQuarantineMutation({ variables: { memberId } }),
    updateConnectedAccountRotationOptIn: (
      connectedAccountId: string,
      allowWorkspaceRotation: boolean,
    ) =>
      updateOptInMutation({
        variables: { connectedAccountId, allowWorkspaceRotation },
      }),
    moveChannelToRotationGroup: (
      messageChannelId: string,
      targetRotationGroupId: string | null,
      targetPosition?: number | null,
    ) =>
      moveChannelMutation({
        variables: {
          messageChannelId,
          targetRotationGroupId,
          targetPosition: targetPosition ?? null,
        },
      }),
    toggleRotationGroupMemberEnabled: (memberId: string, isEnabled: boolean) =>
      toggleMemberEnabledMutation({
        variables: { memberId, isEnabled },
      }),
    creating,
    updating,
    deleting,
    clearingQuarantine,
    updatingOptIn,
    movingChannel,
    togglingMemberEnabled,
  };
};
