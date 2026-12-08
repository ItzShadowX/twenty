import { styled } from '@linaria/react';
import { themeCssVariables } from 'twenty-ui/theme';
import {
  convertWorkflowVersionToCampaignSequence,
  isDefined,
  type WorkflowStepLike,
} from 'twenty-shared/utils';

import { useCampaignIdForCurrentWorkflow } from '@/activities/emails/sequence/hooks/useCampaignIdForCurrentWorkflow';
import { CampaignStepDelaySection } from '@/side-panel/pages/campaign-sequence/components/CampaignStepDelaySection';
import {
  type WorkflowAction,
  type WorkflowTrigger,
} from '@/workflow/types/Workflow';

const StyledContainer = styled.div`
  border-bottom: 1px solid ${themeCssVariables.border.color.medium};
  flex-shrink: 0;
  padding: ${themeCssVariables.spacing[4]} ${themeCssVariables.spacing[3]};
`;

type CampaignActionStepDelayProps = {
  stepId: string;
  trigger: WorkflowTrigger | null;
  steps: WorkflowAction[] | null;
  onActionUpdate?: (action: WorkflowAction) => void;
};

// Outreach and condition editors render their own wait; this covers every other action.
export const CampaignActionStepDelay = ({
  stepId,
  trigger,
  steps,
  onActionUpdate,
}: CampaignActionStepDelayProps) => {
  const { isCampaignWorkflow } = useCampaignIdForCurrentWorkflow();
  const action = steps?.find((step) => step.id === stepId);

  if (!isCampaignWorkflow || !isDefined(action)) {
    return null;
  }

  const isCampaignActionStep = convertWorkflowVersionToCampaignSequence({
    trigger,
    steps: steps as unknown as WorkflowStepLike[],
  }).steps.some(
    (step) => step.id === stepId && step.type === 'WORKFLOW_ACTION',
  );

  if (!isCampaignActionStep) {
    return null;
  }

  return (
    <StyledContainer>
      <CampaignStepDelaySection
        key={stepId}
        delayBefore={action.settings.delayBefore ?? { mode: 'IMMEDIATE' }}
        readonly={!isDefined(onActionUpdate)}
        onChange={(delayBefore) =>
          onActionUpdate?.({
            ...action,
            settings: { ...action.settings, delayBefore },
          } as WorkflowAction)
        }
      />
    </StyledContainer>
  );
};
