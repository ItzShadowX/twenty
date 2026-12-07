import { useQuery } from '@apollo/client/react';

import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

type LinkedInChannelsQueryResult = {
  linkedinChannels: LinkedInChannel[];
};

export const useLinkedInChannels = () => {
  const { data, loading, error, refetch } =
    useQuery<LinkedInChannelsQueryResult>(GET_LINKEDIN_CHANNELS);

  return {
    channels: data?.linkedinChannels ?? [],
    loading,
    error,
    refetch,
  };
};
