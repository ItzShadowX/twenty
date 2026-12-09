import { useApolloClient, useMutation } from '@apollo/client/react';
import { useLingui } from '@lingui/react/macro';
import { useCallback } from 'react';

import { getErrorMessageFromApolloError } from '~/utils/get-error-message-from-apollo-error.util';
import {
  CANCEL_LINKEDIN_LOGIN_SESSION,
  CLICK_LINKEDIN_LOGIN_CAPTCHA,
  GET_LINKEDIN_LOGIN_SESSION_STATE,
  START_LINKEDIN_LOGIN_SESSION,
  SUBMIT_LINKEDIN_LOGIN_VERIFICATION_CODE,
} from '@/settings/accounts/graphql/mutations/linkedinLoginSession';
import { GET_LINKEDIN_CHANNELS } from '@/settings/accounts/graphql/queries/getLinkedInChannels';
import { GET_MY_CONNECTED_ACCOUNTS } from '@/settings/accounts/graphql/queries/getMyConnectedAccounts';
import { GET_MY_MESSAGE_CHANNELS } from '@/settings/accounts/graphql/queries/getMyMessageChannels';
import { type LinkedInLoginSession } from '@/settings/accounts/types/LinkedInLoginSession';

export type LinkedInLoginSessionOptions = {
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

export type StartLinkedInLoginSessionVariablesInput =
  LinkedInLoginSessionOptions & {
    emailOrPhone: string;
    password: string;
  };

type LinkedInLoginStepResult = {
  session: LinkedInLoginSession | null;
  errorMessage: string | null;
};

export const useLinkedInBrowserLogin = () => {
  const { t } = useLingui();
  const client = useApolloClient();

  const [startMutation, { loading: starting }] = useMutation<
    { startLinkedInLoginSession: LinkedInLoginSession },
    { input: StartLinkedInLoginSessionVariablesInput }
  >(START_LINKEDIN_LOGIN_SESSION);

  const [submitCodeMutation, { loading: submittingCode }] = useMutation<
    { submitLinkedInLoginVerificationCode: LinkedInLoginSession },
    { input: { sessionId: string; code: string } }
  >(SUBMIT_LINKEDIN_LOGIN_VERIFICATION_CODE);

  const [clickCaptchaMutation, { loading: clickingCaptcha }] = useMutation<
    { clickLinkedInLoginCaptcha: LinkedInLoginSession },
    { input: { sessionId: string; x: number; y: number } }
  >(CLICK_LINKEDIN_LOGIN_CAPTCHA);

  const [cancelMutation] = useMutation<
    { cancelLinkedInLoginSession: boolean },
    { sessionId: string }
  >(CANCEL_LINKEDIN_LOGIN_SESSION);

  const toErrorMessage = useCallback(
    (error: unknown) =>
      error instanceof Error
        ? getErrorMessageFromApolloError(error)
        : t`Could not sign in to LinkedIn right now. Please try again.`,
    [t],
  );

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
      input: StartLinkedInLoginSessionVariablesInput,
    ): Promise<LinkedInLoginStepResult> => {
      try {
        const result = await startMutation({ variables: { input } });

        return {
          session: result.data?.startLinkedInLoginSession ?? null,
          errorMessage: null,
        };
      } catch (error) {
        return { session: null, errorMessage: toErrorMessage(error) };
      }
    },
    [startMutation, toErrorMessage],
  );

  const submitVerificationCode = useCallback(
    async (
      sessionId: string,
      code: string,
    ): Promise<LinkedInLoginStepResult> => {
      try {
        const result = await submitCodeMutation({
          variables: { input: { sessionId, code } },
        });

        return {
          session: result.data?.submitLinkedInLoginVerificationCode ?? null,
          errorMessage: null,
        };
      } catch (error) {
        return { session: null, errorMessage: toErrorMessage(error) };
      }
    },
    [submitCodeMutation, toErrorMessage],
  );

  const clickCaptcha = useCallback(
    async (
      sessionId: string,
      x: number,
      y: number,
    ): Promise<LinkedInLoginStepResult> => {
      try {
        const result = await clickCaptchaMutation({
          variables: { input: { sessionId, x, y } },
        });

        return {
          session: result.data?.clickLinkedInLoginCaptcha ?? null,
          errorMessage: null,
        };
      } catch (error) {
        return { session: null, errorMessage: toErrorMessage(error) };
      }
    },
    [clickCaptchaMutation, toErrorMessage],
  );

  const fetchSessionState = useCallback(
    async (sessionId: string) => {
      const result = await client.query<{
        linkedinLoginSessionState: LinkedInLoginSession;
      }>({
        query: GET_LINKEDIN_LOGIN_SESSION_STATE,
        variables: { sessionId },
        fetchPolicy: 'network-only',
      });

      return result.data?.linkedinLoginSessionState ?? null;
    },
    [client],
  );

  const cancelSession = useCallback(
    async (sessionId: string) => {
      try {
        await cancelMutation({ variables: { sessionId } });
      } catch {
        // The session may already have expired server-side
      }
    },
    [cancelMutation],
  );

  return {
    startSession,
    submitVerificationCode,
    clickCaptcha,
    fetchSessionState,
    cancelSession,
    refetchLinkedInQueries,
    starting,
    submittingCode,
    clickingCaptcha,
  };
};
