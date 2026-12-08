import { useMutation } from '@apollo/client/react';
import { useLingui } from '@lingui/react/macro';
import { useCallback } from 'react';

import { TEST_LINKEDIN_PROXY } from '@/settings/accounts/graphql/mutations/linkedinLoginSession';
import { type TestLinkedInProxyResult } from '@/settings/accounts/types/LinkedInLoginSession';
import { getErrorMessageFromApolloError } from '~/utils/get-error-message-from-apollo-error.util';

export const useTestLinkedInProxy = () => {
  const { t } = useLingui();
  const [mutate, { loading }] = useMutation<
    { testLinkedInProxy: TestLinkedInProxyResult },
    { proxyUrl: string }
  >(TEST_LINKEDIN_PROXY);

  const testLinkedInProxy = useCallback(
    async (proxyUrl: string): Promise<TestLinkedInProxyResult> => {
      try {
        const result = await mutate({
          variables: { proxyUrl },
        });

        if (result.data?.testLinkedInProxy) {
          return result.data.testLinkedInProxy;
        }

        return {
          ok: false,
          ip: null,
          country: null,
          proxyHostDisplay: null,
          errorMessage: t`Could not verify proxy reachability.`,
        };
      } catch (error) {
        return {
          ok: false,
          ip: null,
          country: null,
          proxyHostDisplay: null,
          errorMessage:
            error instanceof Error
              ? getErrorMessageFromApolloError(error)
              : t`Could not verify proxy reachability.`,
        };
      }
    },
    [mutate, t],
  );

  return { testLinkedInProxy, loading };
};
