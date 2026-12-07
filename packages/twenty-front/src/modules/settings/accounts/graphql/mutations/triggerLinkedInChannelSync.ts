import { gql } from '@apollo/client';

export const TRIGGER_LINKEDIN_CHANNEL_SYNC = gql`
  mutation TriggerLinkedInChannelSync($id: UUID!) {
    triggerLinkedInChannelSync(id: $id)
  }
`;
