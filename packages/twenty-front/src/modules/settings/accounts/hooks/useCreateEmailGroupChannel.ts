import { useMutation } from '@apollo/client/react';

import {
  type MessageChannelContactAutoCreationPolicy,
  type MessageChannelType,
  type MessageChannelVisibility,
} from 'twenty-shared/types';
import { useToast } from 'twenty-ui/components/feedback';
import { type EmailAccountConnectionParameters } from '~/generated-metadata/graphql';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { CREATE_EMAIL_GROUP_CHANNEL } from '@/settings/accounts/graphql/mutations/createEmailGroupChannel';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';

type CreateEmailGroupChannelResult = {
  createEmailGroupChannel: {
    messageChannel: {
      id: string;
      handle: string;
      displayName: string | null;
      visibility: MessageChannelVisibility;
      type: MessageChannelType;
      isSyncEnabled: boolean;
      excludeGroupEmails: boolean;
      contactAutoCreationPolicy: MessageChannelContactAutoCreationPolicy;
    };
  };
};

type CreateEmailGroupChannelVariables = {
  input: {
    handle: string;
    displayName?: string;
    connectionParameters: EmailAccountConnectionParameters;
  };
};

export const useCreateEmailGroupChannel = () => {
  const { enqueueToast } = useToast();

  const [mutate, { loading, error }] = useMutation<
    CreateEmailGroupChannelResult,
    CreateEmailGroupChannelVariables
  >(CREATE_EMAIL_GROUP_CHANNEL, {
    refetchQueries: [
      { query: GET_MY_CONNECTED_ACCOUNTS },
      { query: GET_MY_MESSAGE_CHANNELS },
    ],
  });

  const createEmailGroupChannel = ({
    handle,
    displayName,
    connectionParameters,
  }: CreateEmailGroupChannelVariables['input']) =>
    mutate({
      variables: { input: { handle, displayName, connectionParameters } },
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { createEmailGroupChannel, loading, error };
};
