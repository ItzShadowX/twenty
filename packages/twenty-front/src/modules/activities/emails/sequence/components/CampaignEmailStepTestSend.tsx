import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';
import { IconSend } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { themeCssVariables } from 'twenty-ui/theme';

import { isValidEmailRecipientAddress } from '@/activities/emails/recipients/utils/isValidEmailRecipientAddress';
import { useSendMessageCampaignStepTest } from '@/activities/emails/sequence/hooks/useSendMessageCampaignStepTest';
import { currentUserState } from '@/auth/states/currentUserState';
import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';

const StyledContainer = styled.div`
  align-items: flex-end;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledInput = styled.div`
  flex: 1;
  min-width: 0;
`;

type CampaignEmailStepTestSendProps = {
  campaignId: string;
  stepId: string;
  subject: string;
  body: string;
};

export const CampaignEmailStepTestSend = ({
  campaignId,
  stepId,
  subject,
  body,
}: CampaignEmailStepTestSendProps) => {
  const { t } = useLingui();
  const currentUser = useAtomStateValue(currentUserState);
  const [toAddress, setToAddress] = useState(currentUser?.email ?? '');
  const { sendMessageCampaignStepTest, loading } =
    useSendMessageCampaignStepTest();

  const canSend = isValidEmailRecipientAddress(toAddress) && !loading;

  const handleSend = () => {
    if (!canSend) {
      return;
    }

    void sendMessageCampaignStepTest({
      campaignId,
      stepId,
      toAddress,
      subject,
      body,
    });
  };

  return (
    <StyledContainer>
      <StyledInput>
        <FormTextFieldInput
          label={t`Send a test`}
          placeholder={t`recipient@example.com`}
          defaultValue={toAddress}
          onChange={setToAddress}
        />
      </StyledInput>
      <Button
        size="sm"
        variant="outline"
        startIcon={<IconSend size={14} />}
        disabled={!canSend}
        onClick={handleSend}
      >
        {t`Send test`}
      </Button>
    </StyledContainer>
  );
};
