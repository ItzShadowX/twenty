import { useApolloClient, useMutation } from '@apollo/client/react';
import { useLingui } from '@lingui/react/macro';
import { useCallback } from 'react';
import { useToast } from 'twenty-ui/components/feedback';

import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { getErrorMessageFromApolloError } from '~/utils/get-error-message-from-apollo-error.util';
import {
  CANCEL_LINKEDIN_LOGIN_SESSION,
  COMPLETE_LINKEDIN_LOGIN_SESSION,
  GET_LINKEDIN_LOGIN_SESSION_STATE,
  SEND_LINKEDIN_LOGIN_INPUT,
  START_LINKEDIN_LOGIN_SESSION,
} from '@/settings/accounts/graphql/mutations/linkedinLoginSession';
import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';
import {
  type LinkedInLoginInputType,
  type LinkedInLoginSession,
} from '@/settings/accounts/types/LinkedInLoginSession';

export type StartLinkedInLoginSessionVariablesInput = {
  existingChannelId?: string;
  displayName?: string;
  proxyUrl?: string;
  clearProxy?: boolean;
  userAgent?: string;
  dailySendLimit?: number;
  hourlySendLimit?: number;
  dailyNewConversationLimit?: number;
  isWarmupEnabled?: boolean;
  pollIntervalMinutes?: number;
  activeHoursEnabled?: boolean;
  activeHoursStart?: number;
  activeHoursEnd?: number;
  timezone?: string;
};

export type SendLinkedInLoginInputVariablesInput = {
  sessionId: string;
  type: LinkedInLoginInputType;
  x?: number;
  y?: number;
  deltaX?: number;
  deltaY?: number;
  text?: string;
  key?: string;
};

export const useLinkedInBrowserLogin = () => {
  const { t } = useLingui();
  const client = useApolloClient();
  const { enqueueToast } = useToast();

  const [startMutation, { loading: starting }] = useMutation<
    { startLinkedInLoginSession: LinkedInLoginSession },
    { input?: StartLinkedInLoginSessionVariablesInput }
  >(START_LINKEDIN_LOGIN_SESSION);

  const [sendInputMutation] = useMutation<
    { sendLinkedInLoginInput: LinkedInLoginSession },
    { input: SendLinkedInLoginInputVariablesInput }
  >(SEND_LINKEDIN_LOGIN_INPUT);

  const [completeMutation, { loading: completing }] = useMutation<
    { completeLinkedInLoginSession: LinkedInLoginSession },
    { sessionId: string }
  >(COMPLETE_LINKEDIN_LOGIN_SESSION);

  const [cancelMutation] = useMutation<
    { cancelLinkedInLoginSession: boolean },
    { sessionId: string }
  >(CANCEL_LINKEDIN_LOGIN_SESSION);

  const refetchLinkedInQueries = useCallback(async () => {
    await client.refetchQueries({
      include: [
        GET_LINKEDIN_CHANNELS,
        GET_MY_CONNECTED_ACCOUNTS,
        GET_MY_MESSAGE_CHANNELS,
      ],
    });
  }, [client]);

  const startSession = useCallback(
    async (
      input?: StartLinkedInLoginSessionVariablesInput,
    ): Promise<{
      session: LinkedInLoginSession | null;
      errorMessage: string | null;
    }> => {
      try {
        const result = await startMutation({
          variables: { input },
        });

        return {
          session: result.data?.startLinkedInLoginSession ?? null,
          errorMessage: null,
        };
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? getErrorMessageFromApolloError(error)
            : t`Could not start the LinkedIn browser login session.`;

        enqueueToast(getToastOptionsFromError({ error }));

        return {
          session: null,
          errorMessage,
        };
      }
    },
    [enqueueToast, startMutation, t],
  );

  const fetchSessionState = useCallback(
    async (sessionId: string, lastFrameSeq?: number) => {
      const result = await client.query<{
        linkedinLoginSessionState: LinkedInLoginSession;
      }>({
        query: GET_LINKEDIN_LOGIN_SESSION_STATE,
        variables: { sessionId, lastFrameSeq },
        fetchPolicy: 'network-only',
      });

      return result.data?.linkedinLoginSessionState ?? null;
    },
    [client],
  );

  const sendInput = useCallback(
    async (input: SendLinkedInLoginInputVariablesInput) => {
      try {
        const result = await sendInputMutation({
          variables: { input },
        });

        return result.data?.sendLinkedInLoginInput ?? null;
      } catch {
        return null;
      }
    },
    [sendInputMutation],
  );

  const completeSession = useCallback(
    async (sessionId: string) => {
      try {
        const result = await completeMutation({
          variables: { sessionId },
        });

        return result.data?.completeLinkedInLoginSession ?? null;
      } catch (error) {
        enqueueToast(getToastOptionsFromError({ error }));

        return null;
      }
    },
    [completeMutation, enqueueToast],
  );

  const cancelSession = useCallback(
    async (sessionId: string) => {
      try {
        await cancelMutation({ variables: { sessionId } });
      } catch {
        // Ignore cancel errors if session already expired or closed
      }
    },
    [cancelMutation],
  );

  return {
    startSession,
    fetchSessionState,
    sendInput,
    completeSession,
    cancelSession,
    refetchLinkedInQueries,
    starting,
    completing,
  };
};
