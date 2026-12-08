import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import {
  type CampaignStepType,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { buildDefaultCampaignStep, isDefined } from 'twenty-shared/utils';
import {
  IconBrandLinkedin,
  IconGitBranch,
  IconMail,
  IconUserPlus,
} from 'twenty-ui/icon';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import { useCampaignSequenceActions } from '@/activities/emails/sequence/hooks/useCampaignSequenceActions';
import { useOpenCampaignSequenceSidePanels } from '@/activities/emails/sequence/hooks/useOpenCampaignSequenceSidePanels';
import {
  insertStepIntoSequence,
  resolveCampaignSequence,
} from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';
import { campaignSequenceSidePanelComponentState } from '@/side-panel/pages/campaign-sequence/states/campaignSequenceSidePanelComponentState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { WorkflowNodeIconContainer } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeIconContainer';

const StyledList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[4]} ${themeCssVariables.spacing[3]};
`;

const StyledStepOptionButton = styled.button`
  align-items: center;
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  cursor: pointer;
  display: flex;
  gap: ${themeCssVariables.spacing[3]};
  padding: ${themeCssVariables.spacing[3]};
  text-align: left;
  width: 100%;

  &:hover {
    background: ${themeCssVariables.background.secondary};
  }
`;

const StyledOptionText = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[0.5]};
`;

export const SidePanelCampaignStepCreatePage = () => {
  const { t } = useLingui();
  const theme = useTheme();
  const context = useAtomComponentStateValue(
    campaignSequenceSidePanelComponentState,
  );
  const { saveSequence } = useCampaignSequenceActions();
  const { openStepEdit } = useOpenCampaignSequenceSidePanels();

  const { record: campaign } = useFindOneRecord<MessageCampaign>({
    objectNameSingular: StandardObjectNameSingular.MessageCampaign,
    objectRecordId: context?.campaignId ?? '',
    skip: !isDefined(context?.campaignId),
  });

  if (!isDefined(context) || !isDefined(campaign)) {
    return null;
  }

  const sequence = resolveCampaignSequence(campaign);

  const handleSelectStepType = async (type: CampaignStepType) => {
    const newStep = buildDefaultCampaignStep({
      type,
      isEntryStep: !isDefined(context.parentStepId),
      upstreamStepId: context.parentStepId,
    });

    const nextSequence = insertStepIntoSequence({
      sequence,
      newStep,
      parentStepId: context.parentStepId,
      branchId: context.branchId,
    });

    const saved = await saveSequence({
      campaignId: campaign.id,
      sequenceDefinition: nextSequence,
      silent: true,
    });

    if (saved) {
      openStepEdit({
        campaignId: campaign.id,
        stepId: newStep.id,
        stepName: newStep.name,
      });
    }
  };

  const options: Array<{
    type: CampaignStepType;
    title: string;
    description: string;
    Icon: typeof IconMail;
  }> = [
    {
      type: 'SEND_EMAIL',
      title: t`Send Email`,
      description: t`Send from an emailing domain or connected personal mailbox`,
      Icon: IconMail,
    },
    {
      type: 'SEND_LINKEDIN_CONNECTION',
      title: t`LinkedIn Connection Request`,
      description: t`Send a personalized LinkedIn invite with safety pacing`,
      Icon: IconUserPlus,
    },
    {
      type: 'SEND_LINKEDIN_DM',
      title: t`LinkedIn Message`,
      description: t`Send a direct message on LinkedIn`,
      Icon: IconBrandLinkedin,
    },
    {
      type: 'CONDITION',
      title: t`Condition (If / Else)`,
      description: t`Branch based on email opens, clicks, replies, or LinkedIn acceptance`,
      Icon: IconGitBranch,
    },
  ];

  return (
    <StyledList>
      <Text size="xs" weight="semibold" color="tertiary">
        {t`CHOOSE NEXT STEP`}
      </Text>
      {options.map(({ type, title, description, Icon }) => (
        <StyledStepOptionButton
          key={type}
          type="button"
          onClick={() => handleSelectStepType(type)}
        >
          <WorkflowNodeIconContainer>
            <Icon
              size={theme.icon.size.md}
              stroke={theme.icon.stroke.sm}
              color={themeCssVariables.font.color.secondary}
            />
          </WorkflowNodeIconContainer>
          <StyledOptionText>
            <Text weight="medium" color="primary">
              {title}
            </Text>
            <Text size="sm" color="tertiary">
              {description}
            </Text>
          </StyledOptionText>
        </StyledStepOptionButton>
      ))}
    </StyledList>
  );
};
