import { useMutation } from '@apollo/client/react';

import {
  CREATE_COMMUNICATION_ROTATION_GROUP,
  DELETE_COMMUNICATION_ROTATION_GROUP,
  GET_COMMUNICATION_ROTATION_GROUPS,
  UPDATE_COMMUNICATION_ROTATION_GROUP,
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

  return {
    createRotationGroup: (input: CreateCommunicationRotationGroupInput) =>
      createMutation({ variables: { input } }),
    updateRotationGroup: (input: UpdateCommunicationRotationGroupInput) =>
      updateMutation({ variables: { input } }),
    deleteRotationGroup: (id: string) => deleteMutation({ variables: { id } }),
    creating,
    updating,
    deleting,
  };
};
