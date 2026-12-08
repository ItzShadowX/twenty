import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { Background, ReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo } from 'react';
import {
  MessageCampaignStatus,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { isDefined, validateCampaignSequence } from 'twenty-shared/utils';
import {
  IconClock,
  IconPlayerPause,
  IconPlayerPlay,
  IconSend,
} from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import {
  themeCssVariables,
  useTheme,
  useThemeColorScheme,
} from 'twenty-ui/theme';

import { CampaignSequenceEdge } from '@/activities/emails/sequence/components/CampaignSequenceEdge';
import { CampaignSequenceStepNode } from '@/activities/emails/sequence/components/CampaignSequenceStepNode';
import { CampaignSequenceTriggerNode } from '@/activities/emails/sequence/components/CampaignSequenceTriggerNode';
import { useCampaignSequenceActions } from '@/activities/emails/sequence/hooks/useCampaignSequenceActions';
import { useCampaignSequenceMetrics } from '@/activities/emails/sequence/hooks/useCampaignSequenceMetrics';
import { useOpenCampaignSequenceSidePanels } from '@/activities/emails/sequence/hooks/useOpenCampaignSequenceSidePanels';
import {
  buildCampaignSequenceDiagram,
  resolveCampaignSchedule,
  resolveCampaignSequence,
} from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';

const StyledContainer = styled.div`
  --xy-background-color: ${themeCssVariables.background.primary};
  --xy-node-background-color: none;
  --xy-node-border: none;
  --xy-node-border-radius: none;
  --xy-node-boxshadow-hover: none;
  --xy-node-boxshadow-selected: none;
  background: ${themeCssVariables.background.primary};
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 540px;
  position: relative;
  width: 100%;

  .react-flow__node-input,
  .react-flow__node-default,
  .react-flow__node-output,
  .react-flow__node-group {
    padding: 0;
    text-align: start;
    white-space: nowrap;
    width: auto;
  }
`;

const StyledTopBar = styled.div`
  align-items: center;
  display: flex;
  justify-content: space-between;
  left: ${themeCssVariables.spacing[4]};
  pointer-events: none;
  position: absolute;
  right: ${themeCssVariables.spacing[4]};
  top: ${themeCssVariables.spacing[4]};
  z-index: 5;
`;

const StyledBarGroup = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  pointer-events: auto;
`;

const NODE_TYPES = {
  'campaign-trigger': CampaignSequenceTriggerNode,
  'campaign-step': CampaignSequenceStepNode,
};

const EDGE_TYPES = {
  'campaign-edge': CampaignSequenceEdge,
};

type CampaignSequenceBuilderProps = {
  campaign: MessageCampaign;
};

export const CampaignSequenceBuilder = ({
  campaign,
}: CampaignSequenceBuilderProps) => {
  const { t } = useLingui();
  const theme = useTheme();
  const colorScheme = useThemeColorScheme();
  const { openStepCreate, openStepEdit, openScheduleSettings } =
    useOpenCampaignSequenceSidePanels();
  const {
    launchSequence,
    pauseSequence,
    resumeSequence,
    isLaunching,
    isPausing,
    isResuming,
  } = useCampaignSequenceActions();

  const { record: listRecord } = useFindOneRecord({
    objectNameSingular: StandardObjectNameSingular.MessageList,
    objectRecordId: campaign.listId ?? '',
    skip: !isDefined(campaign.listId),
  });

  const { metricsByStepId } = useCampaignSequenceMetrics({
    campaignId: campaign.id,
    status: campaign.status,
  });

  const sequence = useMemo(() => resolveCampaignSequence(campaign), [campaign]);
  const schedule = useMemo(() => resolveCampaignSchedule(campaign), [campaign]);

  const isEditable =
    campaign.status === MessageCampaignStatus.DRAFT ||
    campaign.status === MessageCampaignStatus.PAUSED;

  const launchIssues = useMemo(
    () =>
      validateCampaignSequence({
        sequence,
        requireExecutableSteps: true,
      }),
    [sequence],
  );

  const { nodes, edges } = useMemo(
    () =>
      buildCampaignSequenceDiagram({
        sequence,
        schedule,
        metricsByStepId,
        listName:
          typeof listRecord?.name === 'string' ? listRecord.name : null,
        isEditable,
        onOpenSchedule: () => openScheduleSettings(campaign.id),
        onSelectStep: (step) =>
          openStepEdit({
            campaignId: campaign.id,
            stepId: step.id,
            stepName: step.name,
          }),
        onAddStep: ({ parentStepId, branchId }) =>
          openStepCreate({
            campaignId: campaign.id,
            parentStepId,
            branchId,
          }),
      }),
    [
      sequence,
      schedule,
      metricsByStepId,
      listRecord?.name,
      isEditable,
      openScheduleSettings,
      campaign.id,
      openStepEdit,
      openStepCreate,
    ],
  );

  const statusTagColor = (() => {
    switch (campaign.status) {
      case MessageCampaignStatus.ACTIVE:
      case MessageCampaignStatus.SCHEDULED:
        return 'blue' as const;
      case MessageCampaignStatus.PAUSED:
        return 'amber' as const;
      case MessageCampaignStatus.COMPLETED:
      case MessageCampaignStatus.SENT:
        return 'green' as const;
      case MessageCampaignStatus.CANCELED:
        return 'red' as const;
      default:
        return 'gray' as const;
    }
  })();

  const statusLabel = (() => {
    switch (campaign.status) {
      case MessageCampaignStatus.DRAFT:
        return t`Draft`;
      case MessageCampaignStatus.SCHEDULED:
        return t`Scheduled`;
      case MessageCampaignStatus.ACTIVE:
        return t`Active`;
      case MessageCampaignStatus.SENDING:
        return t`Sending`;
      case MessageCampaignStatus.PAUSED:
        return t`Paused`;
      case MessageCampaignStatus.COMPLETED:
        return t`Completed`;
      case MessageCampaignStatus.SENT:
        return t`Sent`;
      case MessageCampaignStatus.SENT_WITH_ERRORS:
        return t`Sent with errors`;
      case MessageCampaignStatus.CANCELED:
        return t`Canceled`;
    }
  })();

  return (
    <StyledContainer>
      <StyledTopBar>
        <StyledBarGroup>
          <Tag color={statusTagColor}>{statusLabel}</Tag>
          {isDefined(campaign.enrolledCount) && campaign.enrolledCount > 0 && (
            <Tag color="gray">
              {t`${campaign.enrolledCount} enrolled · ${campaign.repliedCount ?? 0} replied`}
            </Tag>
          )}
        </StyledBarGroup>
        <StyledBarGroup>
          <Button
            startIcon={<IconClock />}
            variant="outline"
            size="sm"
            onClick={() => openScheduleSettings(campaign.id)}
          >
            {t`Schedule & Settings`}
          </Button>
          {campaign.status === MessageCampaignStatus.DRAFT && (
            <Button
              startIcon={<IconSend />}
              variant="solid"
              color="accent"
              size="sm"
              loading={isLaunching}
              disabled={
                isLaunching ||
                !isDefined(campaign.listId) ||
                launchIssues.length > 0
              }
              onClick={() => launchSequence({ campaignId: campaign.id })}
            >
              {t`Launch`}
            </Button>
          )}
          {campaign.status === MessageCampaignStatus.ACTIVE && (
            <Button
              startIcon={<IconPlayerPause />}
              variant="outline"
              size="sm"
              loading={isPausing}
              disabled={isPausing}
              onClick={() => pauseSequence(campaign.id)}
            >
              {t`Pause`}
            </Button>
          )}
          {campaign.status === MessageCampaignStatus.PAUSED && (
            <Button
              startIcon={<IconPlayerPlay />}
              variant="solid"
              color="accent"
              size="sm"
              loading={isResuming}
              disabled={isResuming}
              onClick={() => resumeSequence(campaign.id)}
            >
              {t`Resume`}
            </Button>
          )}
        </StyledBarGroup>
      </StyledTopBar>

      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.3, minZoom: 1, maxZoom: 1 }}
          minZoom={1}
          maxZoom={1}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          colorMode={colorScheme}
          proOptions={{ hideAttribution: true }}
        >
          <Background color={theme.border.color.medium} size={2} />
        </ReactFlow>
      </ReactFlowProvider>
    </StyledContainer>
  );
};
