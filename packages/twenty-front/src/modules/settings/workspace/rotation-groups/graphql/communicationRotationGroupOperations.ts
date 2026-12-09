import { gql } from '@apollo/client';

const COMMUNICATION_ROTATION_GROUP_FRAGMENT = gql`
  fragment CommunicationRotationGroupFields on CommunicationRotationGroup {
    id
    name
    description
    channelKind
    strategy
    stickyPerRecipient
    stickyScope
    espMatchingEnabled
    bounceRateQuarantineThreshold
    quarantineMinSampleSize
    failoverEnabled
    autoAddNewChannels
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
      warmupEnabled
      warmupStartCap
      warmupIncrement
      warmupIntervalDays
      isWarmingUp
      quarantinedUntil
      quarantineReason
      allowWorkspaceRotation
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

export const SIMULATE_COMMUNICATION_ROTATION_GROUP = gql`
  query SimulateCommunicationRotationGroup(
    $id: UUID!
    $count: Int
    $recipientEmail: String
  ) {
    simulateCommunicationRotationGroup(
      id: $id
      count: $count
      recipientEmail: $recipientEmail
    ) {
      matchedEspProvider
      nextPicks {
        pickNumber
        messageChannelId
        handle
        displayName
        provider
        sentToday
        effectiveDailyCap
      }
      skippedMembers {
        messageChannelId
        handle
        reason
        retryAt
      }
    }
  }
`;

export const GET_COMMUNICATION_ROTATION_GROUP_STATS = gql`
  query GetCommunicationRotationGroupStats($id: UUID!, $days: Int) {
    communicationRotationGroupStats(id: $id, days: $days) {
      messageChannelId
      handle
      displayName
      sentCount
      openedCount
      clickedCount
      repliedCount
      bouncedCount
      acceptedCount
      openRate
      replyRate
      bounceRate
    }
  }
`;

export const GET_COMMUNICATION_ROTATION_GROUP_USAGES = gql`
  query GetCommunicationRotationGroupUsages($id: UUID!) {
    communicationRotationGroupUsages(id: $id) {
      id
      kind
      name
      status
      stepCount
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

export const CLEAR_ROTATION_GROUP_MEMBER_QUARANTINE = gql`
  mutation ClearRotationGroupMemberQuarantine($memberId: UUID!) {
    clearRotationGroupMemberQuarantine(memberId: $memberId)
  }
`;

export const UPDATE_CONNECTED_ACCOUNT_ROTATION_OPT_IN = gql`
  mutation UpdateConnectedAccountRotationOptIn(
    $connectedAccountId: UUID!
    $allowWorkspaceRotation: Boolean!
  ) {
    updateConnectedAccountRotationOptIn(
      connectedAccountId: $connectedAccountId
      allowWorkspaceRotation: $allowWorkspaceRotation
    )
  }
`;

export const MOVE_CHANNEL_TO_ROTATION_GROUP = gql`
  mutation MoveChannelToRotationGroup(
    $messageChannelId: UUID!
    $targetRotationGroupId: UUID
    $targetPosition: Int
  ) {
    moveChannelToRotationGroup(
      messageChannelId: $messageChannelId
      targetRotationGroupId: $targetRotationGroupId
      targetPosition: $targetPosition
    )
  }
`;

export const TOGGLE_ROTATION_GROUP_MEMBER_ENABLED = gql`
  mutation ToggleRotationGroupMemberEnabled(
    $memberId: UUID!
    $isEnabled: Boolean!
  ) {
    toggleRotationGroupMemberEnabled(
      memberId: $memberId
      isEnabled: $isEnabled
    )
  }
`;
