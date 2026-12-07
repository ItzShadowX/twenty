import { useMutation } from '@apollo/client/react';
import { useToast } from 'twenty-ui/components/feedback';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { UPDATE_LINKEDIN_CHANNEL } from '@/settings/accounts/graphql/mutations/updateLinkedInChannel';
import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

export type UpdateLinkedInChannelVariablesInput = {
  id: string;
  liAt?: string;
  jsessionId?: string;
  displayName?: string | null;
  proxyUrl?: string;
  clearProxy?: boolean;
  userAgent?: string | null;
  dailySendLimit?: number;
  hourlySendLimit?: number;
  dailyNewConversationLimit?: number;
  isWarmupEnabled?: boolean;
  pollIntervalMinutes?: number;
  activeHoursEnabled?: boolean;
  activeHoursStart?: number;
  activeHoursEnd?: number;
  timezone?: string;
  isSyncEnabled?: boolean;
  isContactAutoCreationEnabled?: boolean;
};

type UpdateLinkedInChannelResult = {
  updateLinkedInChannel: LinkedInChannel;
};

type UpdateLinkedInChannelVariables = {
  input: UpdateLinkedInChannelVariablesInput;
};

export const useUpdateLinkedInChannel = () => {
  const { enqueueToast } = useToast();

  const [mutate, { loading, error }] = useMutation<
    UpdateLinkedInChannelResult,
    UpdateLinkedInChannelVariables
  >(UPDATE_LINKEDIN_CHANNEL, {
    refetchQueries: [
      { query: GET_LINKEDIN_CHANNELS },
      { query: GET_MY_CONNECTED_ACCOUNTS },
      { query: GET_MY_MESSAGE_CHANNELS },
    ],
  });

  const updateLinkedInChannel = (input: UpdateLinkedInChannelVariablesInput) =>
    mutate({
      variables: { input },
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { updateLinkedInChannel, loading, error };
};
