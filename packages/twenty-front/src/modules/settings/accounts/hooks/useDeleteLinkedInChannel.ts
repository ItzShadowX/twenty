import { useMutation } from '@apollo/client/react';
import { useToast } from 'twenty-ui/components/feedback';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { DELETE_LINKEDIN_CHANNEL } from '@/settings/accounts/graphql/mutations/deleteLinkedInChannel';
import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';

type DeleteLinkedInChannelResult = {
  deleteLinkedInChannel: boolean;
};

type DeleteLinkedInChannelVariables = {
  id: string;
};

export const useDeleteLinkedInChannel = () => {
  const { enqueueToast } = useToast();

  const [mutate, { loading, error }] = useMutation<
    DeleteLinkedInChannelResult,
    DeleteLinkedInChannelVariables
  >(DELETE_LINKEDIN_CHANNEL, {
    refetchQueries: [
      { query: GET_LINKEDIN_CHANNELS },
      { query: GET_MY_CONNECTED_ACCOUNTS },
      { query: GET_MY_MESSAGE_CHANNELS },
    ],
  });

  const deleteLinkedInChannel = (id: string) =>
    mutate({
      variables: { id },
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { deleteLinkedInChannel, loading, error };
};
