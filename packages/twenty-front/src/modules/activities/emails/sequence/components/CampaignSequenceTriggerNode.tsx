import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { IconUsersGroup } from 'twenty-ui/icon';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import { type CampaignTriggerNodeData } from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';
import { WorkflowNodeContainer } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeContainer';
import { WorkflowNodeIconContainer } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeIconContainer';
import { WorkflowNodeLabel } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeLabel';
import { WorkflowNodeTitle } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeTitle';

const StyledContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[0.5]};
  min-width: 0;
`;

export const CampaignSequenceTriggerNode = ({
  data,
  selected,
}: NodeProps<Node<CampaignTriggerNodeData>>) => {
  const { t } = useLingui();
  const theme = useTheme();

  return (
    <div>
      <WorkflowNodeContainer
        selected={selected}
        onClick={data.onOpenSchedule}
        style={{ width: 260, maxWidth: 260 }}
      >
        <WorkflowNodeIconContainer>
          <IconUsersGroup
            size={theme.icon.size.md}
            stroke={theme.icon.stroke.sm}
            color={themeCssVariables.font.color.secondary}
          />
        </WorkflowNodeIconContainer>
        <StyledContent>
          <WorkflowNodeLabel selected={selected}>
            {t`AUDIENCE & SCHEDULE`}
          </WorkflowNodeLabel>
          <WorkflowNodeTitle selected={selected} highlight={Boolean(data.listName)}>
            {data.listName ?? t`Select recipient list`}
          </WorkflowNodeTitle>
          <Text size="xs" color="tertiary">
            {data.scheduleSummary}
          </Text>
          <Text size="xs" color="tertiary">
            {data.pacingSummary}
          </Text>
        </StyledContent>
      </WorkflowNodeContainer>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />
    </div>
  );
};
