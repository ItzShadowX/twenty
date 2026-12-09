import { useQuery } from '@apollo/client/react';
import { type CommunicationChannelKind } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import {
  GET_COMMUNICATION_ROTATION_GROUP,
  GET_COMMUNICATION_ROTATION_GROUPS,
} from '@/settings/workspace/rotation-groups/graphql/communicationRotationGroupOperations';
import { type CommunicationRotationGroup } from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';

type GetRotationGroupsQueryResult = {
  communicationRotationGroups: CommunicationRotationGroup[];
};

type GetRotationGroupQueryResult = {
  communicationRotationGroup: CommunicationRotationGroup;
};

export const useCommunicationRotationGroups = (
  channelKind?: CommunicationChannelKind,
) => {
  const { data, loading, error, refetch } =
    useQuery<GetRotationGroupsQueryResult>(GET_COMMUNICATION_ROTATION_GROUPS, {
      variables: isDefined(channelKind) ? { channelKind } : {},
    });

  return {
    rotationGroups: data?.communicationRotationGroups ?? [],
    loading,
    error,
    refetch,
  };
};

export const useCommunicationRotationGroup = (id: string | undefined) => {
  const { data, loading, error, refetch } =
    useQuery<GetRotationGroupQueryResult>(GET_COMMUNICATION_ROTATION_GROUP, {
      variables: { id },
      skip: !isDefined(id) || id.length === 0,
    });

  return {
    rotationGroup: data?.communicationRotationGroup ?? null,
    loading,
    error,
    refetch,
  };
};
