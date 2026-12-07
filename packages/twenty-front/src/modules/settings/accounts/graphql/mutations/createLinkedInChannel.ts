import { gql } from '@apollo/client';

import { LINKEDIN_CHANNEL_FRAGMENT } from '@/settings/accounts/graphql/queries/getLinkedInChannels';

export const CREATE_LINKEDIN_CHANNEL = gql`
  ${LINKEDIN_CHANNEL_FRAGMENT}
  mutation CreateLinkedInChannel($input: CreateLinkedInChannelInput!) {
    createLinkedInChannel(input: $input) {
      ...LinkedInChannelFields
    }
  }
`;
