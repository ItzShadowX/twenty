import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  IconBrandLinkedin,
  IconClock,
  IconGitBranch,
  IconMail,
  IconPlus,
  IconUserPlus,
} from 'twenty-ui/icon';
import { IconButton } from 'twenty-ui/components/input';
import { Button } from 'twenty-ui/primitives/input';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';
import {
  formatCampaignStepDelayLabel,
  isDefined,
} from 'twenty-shared/utils';

import { type CampaignStepNodeData } from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';
import { WorkflowDiagramConnector } from '@/workflow/workflow-diagram/components/WorkflowDiagramConnector';
import { WorkflowNodeContainer } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeContainer';
import { WorkflowNodeIconContainer } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeIconContainer';
import { WorkflowNodeLabel } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeLabel';
import { WorkflowNodeTitle } from '@/workflow/workflow-diagram/workflow-nodes/components/WorkflowNodeTitle';

const StyledNodeWrapper = styled.div`
  align-items: center;
  display: flex;
  flex-direction: column;
  position: relative;
`;

const StyledContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  min-width: 0;
`;

const StyledHeaderRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  justify-content: space-between;
`;

const StyledMetricsRow = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
  margin-top: ${themeCssVariables.spacing[0.5]};
`;

const StyledSubtitle = styled.div`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledLinearAddContainer = styled.div`
  align-items: center;
  display: flex;
  flex-direction: column;
`;

const StyledVerticalLineContainer = styled.div`
  display: flex;
  height: 40px;
  justify-content: center;
  overflow: hidden;
  width: 56px;
`;

const StyledAddButtonRow = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  margin-top: ${themeCssVariables.spacing[2]};
`;

export const CampaignSequenceStepNode = ({
  data,
  selected,
}: NodeProps<Node<CampaignStepNodeData>>) => {
  const { t } = useLingui();
  const theme = useTheme();
  const { step, metrics, isEditable, hasOutgoingSteps, onSelectStep, onAddStep } =
    data;

  const stepIcon = (() => {
    switch (step.type) {
      case 'SEND_EMAIL':
        return (
          <IconMail
            size={theme.icon.size.md}
            stroke={theme.icon.stroke.sm}
            color={themeCssVariables.font.color.secondary}
          />
        );
      case 'SEND_LINKEDIN_CONNECTION':
        return (
          <IconUserPlus
            size={theme.icon.size.md}
            stroke={theme.icon.stroke.sm}
            color={themeCssVariables.font.color.secondary}
          />
        );
      case 'SEND_LINKEDIN_DM':
        return (
          <IconBrandLinkedin
            size={theme.icon.size.md}
            stroke={theme.icon.stroke.sm}
            color={themeCssVariables.font.color.secondary}
          />
        );
      case 'CONDITION':
        return (
          <IconGitBranch
            size={theme.icon.size.md}
            stroke={theme.icon.stroke.sm}
            color={themeCssVariables.font.color.secondary}
          />
        );
    }
  })();

  const stepTypeLabel = (() => {
    switch (step.type) {
      case 'SEND_EMAIL':
        return step.settings.senderType === 'CONNECTED_ACCOUNT'
          ? t`EMAIL · MAILBOX`
          : t`EMAIL · DOMAIN`;
      case 'SEND_LINKEDIN_CONNECTION':
        return t`LINKEDIN CONNECT`;
      case 'SEND_LINKEDIN_DM':
        return t`LINKEDIN MESSAGE`;
      case 'CONDITION':
        return t`CONDITION`;
    }
  })();

  const subtitle = (() => {
    switch (step.type) {
      case 'SEND_EMAIL':
        return step.settings.subject || t`No subject yet`;
      case 'SEND_LINKEDIN_CONNECTION':
        return step.settings.noteTemplate || t`Connection request`;
      case 'SEND_LINKEDIN_DM':
        return step.settings.bodyTemplate.slice(0, 48) || t`No message yet`;
      case 'CONDITION':
        return t`${step.settings.branches.length} branches`;
    }
  })();

  const emptyBranches =
    step.type === 'CONDITION'
      ? step.settings.branches.filter(
          (branch) => branch.nextStepIds.length === 0,
        )
      : [];

  return (
    <StyledNodeWrapper>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <WorkflowNodeContainer
        selected={selected}
        onClick={() => onSelectStep(step)}
        style={{ width: 260, maxWidth: 260 }}
      >
        <WorkflowNodeIconContainer>{stepIcon}</WorkflowNodeIconContainer>
        <StyledContent>
          <StyledHeaderRow>
            <WorkflowNodeLabel selected={selected}>
              {stepTypeLabel}
            </WorkflowNodeLabel>
            {step.delayBefore.mode !== 'IMMEDIATE' && (
              <Tag color="gray" startIcon={<IconClock />}>
                {formatCampaignStepDelayLabel(step.delayBefore)}
              </Tag>
            )}
          </StyledHeaderRow>
          <WorkflowNodeTitle selected={selected} highlight>
            {step.name}
          </WorkflowNodeTitle>
          <StyledSubtitle>
            <Text size="sm" color="tertiary">
              {subtitle}
            </Text>
          </StyledSubtitle>
          {isDefined(metrics) && (
            <StyledMetricsRow>
              {step.type === 'SEND_EMAIL' && (
                <>
                  <Text size="xs" color="tertiary">
                    {t`Sent ${metrics.sentCount}`}
                  </Text>
                  <Text size="xs" color="tertiary">
                    {t`Opened ${metrics.openedCount}`}
                  </Text>
                  <Text size="xs" color="tertiary">
                    {t`Replied ${metrics.repliedCount}`}
                  </Text>
                </>
              )}
              {step.type === 'SEND_LINKEDIN_CONNECTION' && (
                <>
                  <Text size="xs" color="tertiary">
                    {t`Sent ${metrics.sentCount}`}
                  </Text>
                  <Text size="xs" color="tertiary">
                    {t`Accepted ${metrics.acceptedCount}`}
                  </Text>
                </>
              )}
              {step.type === 'SEND_LINKEDIN_DM' && (
                <>
                  <Text size="xs" color="tertiary">
                    {t`Sent ${metrics.sentCount}`}
                  </Text>
                  <Text size="xs" color="tertiary">
                    {t`Replied ${metrics.repliedCount}`}
                  </Text>
                </>
              )}
              {metrics.waitingDelayCount + metrics.waitingSendSlotCount > 0 && (
                <Text size="xs" color="tertiary">
                  {t`Waiting ${metrics.waitingDelayCount + metrics.waitingSendSlotCount}`}
                </Text>
              )}
            </StyledMetricsRow>
          )}
        </StyledContent>
      </WorkflowNodeContainer>
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />

      {isEditable && step.type !== 'CONDITION' && !hasOutgoingSteps && (
        <StyledLinearAddContainer>
          <StyledVerticalLineContainer>
            <WorkflowDiagramConnector />
          </StyledVerticalLineContainer>
          <IconButton
            size="sm"
            aria-label={t`Add step`}
            onClick={(event) => {
              event.stopPropagation();
              onAddStep({ parentStepId: step.id });
            }}
          >
            <IconPlus />
          </IconButton>
        </StyledLinearAddContainer>
      )}

      {isEditable && step.type === 'CONDITION' && emptyBranches.length > 0 && (
        <StyledAddButtonRow>
          {emptyBranches.map((branch) => (
            <Button
              key={branch.id}
              size="sm"
              variant="outline"
              startIcon={<IconPlus />}
              onClick={(event) => {
                event.stopPropagation();
                onAddStep({ parentStepId: step.id, branchId: branch.id });
              }}
            >
              {branch.label}
            </Button>
          ))}
        </StyledAddButtonRow>
      )}
    </StyledNodeWrapper>
  );
};
