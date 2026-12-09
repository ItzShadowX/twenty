import { gql } from '@apollo/client';

const COMMUNICATION_ROTATION_GROUP_FRAGMENT = gql`
  fragment CommunicationRotationGroupFields on CommunicationRotationGroup {
    id
    name
    description
    channelKind
    strategy
    stickyPerRecipient
    failoverEnabled
    isActive
    activeMemberCount
    totalMemberCount
    createdAt
    updatedAt
    members {
      id
      messageChannelId
      connectedAccountId
      handle
      displayName
      provider
      channelType
      position
      dailySendCapOverride
      isEnabled
      isHealthy
      healthReason
      sentToday
      effectiveDailyCap
    }
  }
`;

export const GET_COMMUNICATION_ROTATION_GROUPS = gql`
  ${COMMUNICATION_ROTATION_GROUP_FRAGMENT}
  query GetCommunicationRotationGroups($channelKind: CommunicationChannelKind) {
    communicationRotationGroups(channelKind: $channelKind) {
      ...CommunicationRotationGroupFields
    }
  }
`;

export const GET_COMMUNICATION_ROTATION_GROUP = gql`
  ${COMMUNICATION_ROTATION_GROUP_FRAGMENT}
  query GetCommunicationRotationGroup($id: UUID!) {
    communicationRotationGroup(id: $id) {
      ...CommunicationRotationGroupFields
    }
  }
`;

export const CREATE_COMMUNICATION_ROTATION_GROUP = gql`
  ${COMMUNICATION_ROTATION_GROUP_FRAGMENT}
  mutation CreateCommunicationRotationGroup(
    $input: CreateCommunicationRotationGroupInput!
  ) {
    createCommunicationRotationGroup(input: $input) {
      ...CommunicationRotationGroupFields
    }
  }
`;

export const UPDATE_COMMUNICATION_ROTATION_GROUP = gql`
  ${COMMUNICATION_ROTATION_GROUP_FRAGMENT}
  mutation UpdateCommunicationRotationGroup(
    $input: UpdateCommunicationRotationGroupInput!
  ) {
    updateCommunicationRotationGroup(input: $input) {
      ...CommunicationRotationGroupFields
    }
  }
`;

export const DELETE_COMMUNICATION_ROTATION_GROUP = gql`
  mutation DeleteCommunicationRotationGroup($id: UUID!) {
    deleteCommunicationRotationGroup(id: $id)
  }
`;
