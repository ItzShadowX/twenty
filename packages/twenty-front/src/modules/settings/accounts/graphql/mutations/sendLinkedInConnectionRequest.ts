import { gql } from '@apollo/client';

export const SEND_LINKEDIN_CONNECTION_REQUEST = gql`
  mutation SendLinkedInConnectionRequest(
    $input: SendLinkedInConnectionRequestInput!
  ) {
    sendLinkedInConnectionRequest(input: $input) {
      status
      recipientName
      recipientLinkedInUrl
      scheduledDelaySeconds
    }
  }
`;
