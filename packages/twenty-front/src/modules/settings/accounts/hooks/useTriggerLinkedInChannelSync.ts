import { useMutation } from '@apollo/client/react';
import { useToast } from 'twenty-ui/components/feedback';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { TRIGGER_LINKEDIN_CHANNEL_SYNC } from '@/settings/accounts/graphql/mutations/triggerLinkedInChannelSync';

type TriggerLinkedInChannelSyncResult = {
  triggerLinkedInChannelSync: boolean;
};

type TriggerLinkedInChannelSyncVariables = {
  id: string;
};

export const useTriggerLinkedInChannelSync = () => {
  const { enqueueToast } = useToast();

  const [mutate, { loading, error }] = useMutation<
    TriggerLinkedInChannelSyncResult,
    TriggerLinkedInChannelSyncVariables
  >(TRIGGER_LINKEDIN_CHANNEL_SYNC);

  const triggerLinkedInChannelSync = (id: string) =>
    mutate({
      variables: { id },
      onError: (mutationError) => {
        enqueueToast(getToastOptionsFromError({ error: mutationError }));
      },
    });

  return { triggerLinkedInChannelSync, loading, error };
};
