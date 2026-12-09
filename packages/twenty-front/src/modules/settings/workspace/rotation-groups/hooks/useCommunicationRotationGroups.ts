import { useLazyQuery, useQuery } from '@apollo/client/react';
import { type CommunicationChannelKind } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import {
  GET_COMMUNICATION_ROTATION_GROUP,
  GET_COMMUNICATION_ROTATION_GROUPS,
  GET_COMMUNICATION_ROTATION_GROUP_STATS,
  GET_COMMUNICATION_ROTATION_GROUP_USAGES,
  SIMULATE_COMMUNICATION_ROTATION_GROUP,
} from '@/settings/workspace/rotation-groups/graphql/communicationRotationGroupOperations';
import {
  type CommunicationRotationGroup,
  type CommunicationRotationGroupMemberStats,
  type CommunicationRotationGroupUsage,
  type CommunicationRotationSimulation,
} from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';

type GetRotationGroupsQueryResult = {
  communicationRotationGroups: CommunicationRotationGroup[];
};

type GetRotationGroupQueryResult = {
  communicationRotationGroup: CommunicationRotationGroup;
};

type GetRotationGroupStatsResult = {
  communicationRotationGroupStats: CommunicationRotationGroupMemberStats[];
};

type GetRotationGroupUsagesResult = {
  communicationRotationGroupUsages: CommunicationRotationGroupUsage[];
};

type SimulateRotationGroupResult = {
  simulateCommunicationRotationGroup: CommunicationRotationSimulation;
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

export const useCommunicationRotationGroupStats = (
  id: string | undefined,
  days = 30,
) => {
  const { data, loading, refetch } = useQuery<GetRotationGroupStatsResult>(
    GET_COMMUNICATION_ROTATION_GROUP_STATS,
    {
      variables: { id, days },
      skip: !isDefined(id) || id.length === 0,
    },
  );

  return {
    stats: data?.communicationRotationGroupStats ?? [],
    loading,
    refetch,
  };
};

export const useCommunicationRotationGroupUsages = (id: string | undefined) => {
  const { data, loading, refetch } = useQuery<GetRotationGroupUsagesResult>(
    GET_COMMUNICATION_ROTATION_GROUP_USAGES,
    {
      variables: { id },
      skip: !isDefined(id) || id.length === 0,
    },
  );

  return {
    usages: data?.communicationRotationGroupUsages ?? [],
    loading,
    refetch,
  };
};

export const useSimulateCommunicationRotationGroup = () => {
  const [runSimulation, { data, loading }] =
    useLazyQuery<SimulateRotationGroupResult>(
      SIMULATE_COMMUNICATION_ROTATION_GROUP,
      { fetchPolicy: 'network-only' },
    );

  return {
    simulate: (variables: {
      id: string;
      count?: number;
      recipientEmail?: string;
    }) => runSimulation({ variables }),
    simulation: data?.simulateCommunicationRotationGroup ?? null,
    loading,
  };
};
