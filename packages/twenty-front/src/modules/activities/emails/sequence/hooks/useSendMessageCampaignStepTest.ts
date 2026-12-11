import { useMutation } from '@apollo/client/react';
import { useLingui } from '@lingui/react/macro';
import { useToast } from 'twenty-ui/components/feedback';

import { SEND_MESSAGE_CAMPAIGN_STEP_TEST } from '@/activities/emails/sequence/graphql/campaignSequenceOperations';
import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';

type SendMessageCampaignStepTestInput = {
  campaignId: string;
  stepId: string;
  toAddress: string;
  subject: string;
  body: string;
};

export const useSendMessageCampaignStepTest = () => {
  const { t } = useLingui();
  const { enqueueToast } = useToast();
  const [sendMessageCampaignStepTestMutation, { loading }] = useMutation<
    { sendMessageCampaignStepTest: { success: boolean } },
    { input: SendMessageCampaignStepTestInput }
  >(SEND_MESSAGE_CAMPAIGN_STEP_TEST);

  const sendMessageCampaignStepTest = async (
    input: SendMessageCampaignStepTestInput,
  ) => {
    const { toAddress } = input;

    try {
      const result = await sendMessageCampaignStepTestMutation({
        variables: { input },
      });

      if (result.data?.sendMessageCampaignStepTest?.success !== true) {
        enqueueToast({
          status: 'error',
          children: t`Failed to send test email`,
        });

        return;
      }

      enqueueToast({
        status: 'success',
        children: t`Test email sent to ${toAddress}`,
      });
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));
    }
  };

  return { sendMessageCampaignStepTest, loading };
};
