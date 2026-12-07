import { useMutation } from '@apollo/client/react';
import { useToast } from 'twenty-ui/components/feedback';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { CREATE_LINKEDIN_CHANNEL } from '@/settings/accounts/graphql/mutations/createLinkedInChannel';
import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';
import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

export type CreateLinkedInChannelVariablesInput = {
  liAt: string;
  jsessionId: string;
  displayName?: string;
  proxyUrl?: string;
  userAgent?: string;
  dailySendLimit?: number;
  pollIntervalMinutes?: number;
};

type CreateLinkedInChannelResult = {
  createLinkedInChannel: LinkedInChannel;
};

type CreateLinkedInChannelVariables = {
  input: CreateLinkedInChannelVariablesInput;
};

export const useCreateLinkedInChannel = () => {
  const { enqueueToast } = useToast();

  const [mutate, { loading, error }] = useMutation<
    CreateLinkedInChannelResult,
    CreateLinkedInChannelVariables
  >(CREATE_LINKEDIN_CHANNEL, {
    refetchQueries: [
      { query: GET_LINKEDIN_CHANNELS },
      { query: GET_MY_CONNECTED_ACCOUNTS },
      { query: GET_MY_MESSAGE_CHANNELS },
    ],
  });

  const createLinkedInChannel = (input: CreateLinkedInChannelVariablesInput) =>
    mutate({
      variables: { input },
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { createLinkedInChannel, loading, error };
};
