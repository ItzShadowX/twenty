import { useMutation } from '@apollo/client/react';
import { PermissionFlagType } from 'twenty-shared/constants';
import { useToast } from 'twenty-ui/components/feedback';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { SEND_LINKEDIN_CONNECTION_REQUEST } from '@/settings/accounts/graphql/mutations/sendLinkedInConnectionRequest';
import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { useHasPermissionFlag } from '@/settings/roles/hooks/useHasPermissionFlag';

export type SendLinkedInConnectionRequestOutput = {
  status: 'SENT' | 'QUEUED';
  recipientName: string;
  recipientLinkedInUrl: string;
  scheduledDelaySeconds: number;
};

type SendLinkedInConnectionRequestResult = {
  sendLinkedInConnectionRequest: SendLinkedInConnectionRequestOutput;
};

type SendLinkedInConnectionRequestVariables = {
  input: {
    messageChannelId: string;
    personId?: string;
    linkedInUrl?: string;
    note?: string;
  };
};

export const useSendLinkedInConnectionRequest = () => {
  const { enqueueToast } = useToast();
  const canManageWorkspace = useHasPermissionFlag(PermissionFlagType.WORKSPACE);

  const [mutate, { loading, error }] = useMutation<
    SendLinkedInConnectionRequestResult,
    SendLinkedInConnectionRequestVariables
  >(SEND_LINKEDIN_CONNECTION_REQUEST);

  const sendLinkedInConnectionRequest = (
    input: SendLinkedInConnectionRequestVariables['input'],
  ) =>
    mutate({
      variables: { input },
      ...(canManageWorkspace
        ? { refetchQueries: [GET_LINKEDIN_CHANNELS] }
        : {}),
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { sendLinkedInConnectionRequest, loading, error };
};
