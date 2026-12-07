import { useMutation } from '@apollo/client/react';

import { useToast } from 'twenty-ui/components/feedback';
import { type EmailAccountConnectionParameters } from '~/generated-metadata/graphql';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { UPDATE_EMAIL_GROUP_CHANNEL } from '@/settings/accounts/graphql/mutations/updateEmailGroupChannel';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';

import { type PublicEmailConnectionParameters } from '@/accounts/types/MessageChannel';

type UpdateEmailGroupChannelResult = {
  updateEmailGroupChannel: {
    id: string;
    displayName: string | null;
    isSyncEnabled: boolean;
    connectedAccount?: {
      id: string;
      handle: string;
      connectionParameters?: PublicEmailConnectionParameters | null;
    } | null;
  };
};

type UpdateEmailGroupChannelVariables = {
  input: {
    id: string;
    displayName?: string | null;
    connectionParameters?: EmailAccountConnectionParameters;
  };
};

export const useUpdateEmailGroupChannel = () => {
  const { enqueueToast } = useToast();

  const [mutate, { loading, error }] = useMutation<
    UpdateEmailGroupChannelResult,
    UpdateEmailGroupChannelVariables
  >(UPDATE_EMAIL_GROUP_CHANNEL, {
    refetchQueries: [
      { query: GET_MY_CONNECTED_ACCOUNTS },
      { query: GET_MY_MESSAGE_CHANNELS },
    ],
  });

  const updateEmailGroupChannel = ({
    id,
    displayName,
    connectionParameters,
  }: UpdateEmailGroupChannelVariables['input']) =>
    mutate({
      variables: {
        input: {
          id,
          ...(displayName !== undefined ? { displayName } : {}),
          ...(connectionParameters !== undefined
            ? { connectionParameters }
            : {}),
        },
      },
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { updateEmailGroupChannel, loading, error };
};
