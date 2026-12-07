import { gql } from '@apollo/client';

import { LINKEDIN_CHANNEL_FRAGMENT } from '@/settings/accounts/graphql/queries/getLinkedInChannels';

export const UPDATE_LINKEDIN_CHANNEL = gql`
  ${LINKEDIN_CHANNEL_FRAGMENT}
  mutation UpdateLinkedInChannel($input: UpdateLinkedInChannelInput!) {
    updateLinkedInChannel(input: $input) {
      ...LinkedInChannelFields
    }
  }
`;
