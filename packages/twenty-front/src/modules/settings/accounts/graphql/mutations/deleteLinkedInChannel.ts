import { gql } from '@apollo/client';

export const DELETE_LINKEDIN_CHANNEL = gql`
  mutation DeleteLinkedInChannel($id: UUID!) {
    deleteLinkedInChannel(id: $id)
  }
`;
