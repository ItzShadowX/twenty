import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';

import { CampaignSentEnvelope } from '@/activities/emails/components/CampaignSentEnvelope';
import { EmailEditorCanvas } from '@/activities/emails/editor/components/EmailEditorCanvas';
import { CAMPAIGN_BODY_EDITOR_PROFILE } from '@/activities/emails/editor/constants/CampaignBodyEditorProfile';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { FormAdvancedTextFieldInput } from '@/advanced-text-editor/components/FormAdvancedTextFieldInput';
import { StyledWidgetScrollContainer } from '@/ui/layout/components/WidgetContentContainer';

const StyledPreview = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
`;

type CampaignSentPreviewProps = {
  campaign: MessageCampaign;
};

export const CampaignSentPreview = ({ campaign }: CampaignSentPreviewProps) => {
  const { t } = useLingui();

  return (
    <StyledPreview>
      <CampaignSentEnvelope campaign={campaign} />
      <StyledWidgetScrollContainer>
        <FormAdvancedTextFieldInput
          defaultValue={campaign.bodyTemplate}
          readonly
          profile={CAMPAIGN_BODY_EDITOR_PROFILE}
          EditorComponent={EmailEditorCanvas}
          placeholder={t`No content`}
        />
      </StyledWidgetScrollContainer>
    </StyledPreview>
  );
};
