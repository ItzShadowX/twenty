import { type Edge, type Node } from '@xyflow/react';
import {
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  type CampaignStep,
  type CampaignStepMetrics,
} from 'twenty-shared/types';
import {
  buildDefaultCampaignSendingSchedule,
  convertLegacyDraftToOneStepSequence,
  formatCampaignStepDelayLabel,
  isDefined,
} from 'twenty-shared/utils';
import { computeWorkflowLayout } from 'twenty-shared/workflow';

import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';

export const CAMPAIGN_TRIGGER_NODE_ID = 'campaign-trigger-node';

export type CampaignTriggerNodeData = {
  kind: 'TRIGGER';
  listName: string | null;
  scheduleSummary: string;
  pacingSummary: string;
  isEditable: boolean;
  onOpenSchedule: () => void;
};

export type CampaignStepNodeData = {
  kind: 'STEP';
  step: CampaignStep;
  metrics?: CampaignStepMetrics;
  isEditable: boolean;
  hasOutgoingSteps: boolean;
  onSelectStep: (step: CampaignStep) => void;
  onAddStep: (args: { parentStepId: string; branchId?: string }) => void;
};

export type CampaignEdgeData = {
  branchLabel?: string;
  branchCount?: number;
  delayLabel?: string;
};

export const resolveCampaignSequence = (
  campaign: MessageCampaign,
): CampaignSequenceDefinition => {
  if (isDefined(campaign.sequenceDefinition)) {
    return campaign.sequenceDefinition;
  }

  return convertLegacyDraftToOneStepSequence({
    fromAddress: campaign.fromAddress?.primaryEmail ?? null,
    subject: campaign.subject,
    bodyTemplate: campaign.bodyTemplate,
    unsubscribeTopicId: campaign.unsubscribeTopicId,
  });
};

export const resolveCampaignSchedule = (
  campaign: MessageCampaign,
): CampaignSendingSchedule => {
  if (isDefined(campaign.sendingSchedule)) {
    return campaign.sendingSchedule;
  }

  return buildDefaultCampaignSendingSchedule('UTC');
};

export const formatScheduleSummary = (
  schedule: CampaignSendingSchedule,
): string => {
  const firstWindow = schedule.windows[0];

  if (!isDefined(firstWindow)) {
    return schedule.timezone;
  }

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days = firstWindow.daysOfWeek
    .slice()
    .sort((left, right) => left - right)
    .map((day) => dayNames[day]);

  const dayLabel =
    days.length === 5 &&
    firstWindow.daysOfWeek.every((day) => day >= 1 && day <= 5)
      ? 'Mon–Fri'
      : days.length === 7
        ? 'Every day'
        : days.join(', ');

  return `${dayLabel} · ${firstWindow.startTime}–${firstWindow.endTime} ${schedule.timezone}`;
};

export const formatPacingSummary = (
  schedule: CampaignSendingSchedule,
): string => {
  if (schedule.pacing.mode === 'IMMEDIATE_BATCH') {
    return 'Immediate batch';
  }

  const interval =
    schedule.pacing.minIntervalSeconds === schedule.pacing.maxIntervalSeconds
      ? `${schedule.pacing.minIntervalSeconds}s interval`
      : `${schedule.pacing.minIntervalSeconds}–${schedule.pacing.maxIntervalSeconds}s interval`;

  if (isDefined(schedule.pacing.maxSendsPerDayPerChannel)) {
    return `${interval} · max ${schedule.pacing.maxSendsPerDayPerChannel}/day`;
  }

  return interval;
};

export const insertStepIntoSequence = ({
  sequence,
  newStep,
  parentStepId,
  branchId,
}: {
  sequence: CampaignSequenceDefinition;
  newStep: CampaignStep;
  parentStepId?: string;
  branchId?: string;
}): CampaignSequenceDefinition => {
  if (!isDefined(parentStepId) || parentStepId === CAMPAIGN_TRIGGER_NODE_ID) {
    const previousEntryId = sequence.entryStepId;
    const stepToAdd: CampaignStep =
      isDefined(previousEntryId) && newStep.type !== 'CONDITION'
        ? { ...newStep, nextStepIds: [previousEntryId] }
        : newStep;

    return {
      ...sequence,
      entryStepId: stepToAdd.id,
      steps: [stepToAdd, ...sequence.steps],
    };
  }

  let updatedSteps = sequence.steps.map((step) => {
    if (step.id !== parentStepId) {
      return step;
    }

    if (step.type === 'CONDITION' && isDefined(branchId)) {
      return {
        ...step,
        settings: {
          ...step.settings,
          branches: step.settings.branches.map((branch) =>
            branch.id === branchId
              ? { ...branch, nextStepIds: [newStep.id] }
              : branch,
          ),
        },
      };
    }

    return {
      ...step,
      nextStepIds: [...step.nextStepIds, newStep.id],
    };
  });

  updatedSteps = [...updatedSteps, newStep];

  return {
    ...sequence,
    steps: updatedSteps,
  };
};

export const updateStepInSequence = ({
  sequence,
  updatedStep,
}: {
  sequence: CampaignSequenceDefinition;
  updatedStep: CampaignStep;
}): CampaignSequenceDefinition => ({
  ...sequence,
  steps: sequence.steps.map((step) =>
    step.id === updatedStep.id ? updatedStep : step,
  ),
});

export const deleteStepFromSequence = ({
  sequence,
  stepId,
}: {
  sequence: CampaignSequenceDefinition;
  stepId: string;
}): CampaignSequenceDefinition => {
  const target = sequence.steps.find((step) => step.id === stepId);

  if (!isDefined(target)) {
    return sequence;
  }

  const replacementNextIds =
    target.type === 'CONDITION'
      ? target.settings.branches[0]?.nextStepIds ?? []
      : target.nextStepIds;

  const remainingSteps = sequence.steps
    .filter((step) => step.id !== stepId)
    .map((step) => {
      if (step.type === 'CONDITION') {
        return {
          ...step,
          settings: {
            ...step.settings,
            branches: step.settings.branches.map((branch) => ({
              ...branch,
              nextStepIds: branch.nextStepIds.flatMap((nextId) =>
                nextId === stepId ? replacementNextIds : [nextId],
              ),
            })),
          },
        };
      }

      return {
        ...step,
        nextStepIds: step.nextStepIds.flatMap((nextId) =>
          nextId === stepId ? replacementNextIds : [nextId],
        ),
      };
    });

  const nextEntryStepId =
    sequence.entryStepId === stepId
      ? replacementNextIds[0] ?? remainingSteps[0]?.id ?? null
      : sequence.entryStepId;

  return {
    ...sequence,
    entryStepId: nextEntryStepId,
    steps: remainingSteps,
  };
};

export const buildCampaignSequenceDiagram = ({
  sequence,
  schedule,
  metricsByStepId,
  listName,
  isEditable,
  onAddStep,
  onSelectStep,
  onOpenSchedule,
}: {
  sequence: CampaignSequenceDefinition;
  schedule: CampaignSendingSchedule;
  metricsByStepId: Map<string, CampaignStepMetrics>;
  listName: string | null;
  isEditable: boolean;
  onAddStep: (args: { parentStepId: string; branchId?: string }) => void;
  onSelectStep: (step: CampaignStep) => void;
  onOpenSchedule: () => void;
}): {
  nodes: Node<CampaignTriggerNodeData | CampaignStepNodeData>[];
  edges: Edge<CampaignEdgeData>[];
} => {
  const stepById = new Map(sequence.steps.map((step) => [step.id, step]));

  const layoutNodes = [
    { id: CAMPAIGN_TRIGGER_NODE_ID, width: 260, height: 68 },
    ...sequence.steps.map((step) => ({
      id: step.id,
      width: 260,
      height: step.type === 'CONDITION' ? 92 : 84,
    })),
  ];

  const layoutEdges: Array<{ source: string; target: string }> = [];
  const edges: Edge<CampaignEdgeData>[] = [];

  if (isDefined(sequence.entryStepId) && stepById.has(sequence.entryStepId)) {
    const entryStep = stepById.get(sequence.entryStepId)!;

    layoutEdges.push({
      source: CAMPAIGN_TRIGGER_NODE_ID,
      target: entryStep.id,
    });
    edges.push({
      id: `${CAMPAIGN_TRIGGER_NODE_ID}->${entryStep.id}`,
      source: CAMPAIGN_TRIGGER_NODE_ID,
      target: entryStep.id,
      type: 'campaign-edge',
      data: {
        delayLabel:
          entryStep.delayBefore.mode !== 'IMMEDIATE'
            ? formatCampaignStepDelayLabel(entryStep.delayBefore)
            : undefined,
      },
    });
  }

  for (const step of sequence.steps) {
    if (step.type === 'CONDITION') {
      const stepMetrics = metricsByStepId.get(step.id);

      for (const branch of step.settings.branches) {
        const branchCount = stepMetrics?.branches.find(
          (entry) => entry.branchId === branch.id,
        )?.count;

        for (const nextId of branch.nextStepIds) {
          const targetStep = stepById.get(nextId);

          if (!isDefined(targetStep)) {
            continue;
          }

          layoutEdges.push({ source: step.id, target: targetStep.id });
          edges.push({
            id: `${step.id}:${branch.id}->${targetStep.id}`,
            source: step.id,
            target: targetStep.id,
            type: 'campaign-edge',
            data: {
              branchLabel: branch.label,
              branchCount,
              delayLabel:
                targetStep.delayBefore.mode !== 'IMMEDIATE'
                  ? formatCampaignStepDelayLabel(targetStep.delayBefore)
                  : undefined,
            },
          });
        }
      }
    } else {
      for (const nextId of step.nextStepIds) {
        const targetStep = stepById.get(nextId);

        if (!isDefined(targetStep)) {
          continue;
        }

        layoutEdges.push({ source: step.id, target: targetStep.id });
        edges.push({
          id: `${step.id}->${targetStep.id}`,
          source: step.id,
          target: targetStep.id,
          type: 'campaign-edge',
          data: {
            delayLabel:
              targetStep.delayBefore.mode !== 'IMMEDIATE'
                ? formatCampaignStepDelayLabel(targetStep.delayBefore)
                : undefined,
          },
        });
      }
    }
  }

  const layoutPositions = computeWorkflowLayout({
    nodes: layoutNodes,
    edges: layoutEdges,
    options: {
      ranksep: 88,
      nodesep: 80,
      rankdir: 'TB',
    },
  });

  const positionById = new Map(
    layoutPositions.map((entry) => [entry.id, entry.centerPosition]),
  );

  const nodes: Node<CampaignTriggerNodeData | CampaignStepNodeData>[] = [
    {
      id: CAMPAIGN_TRIGGER_NODE_ID,
      type: 'campaign-trigger',
      position: positionById.get(CAMPAIGN_TRIGGER_NODE_ID) ?? { x: 0, y: 0 },
      data: {
        kind: 'TRIGGER',
        listName,
        scheduleSummary: formatScheduleSummary(schedule),
        pacingSummary: formatPacingSummary(schedule),
        isEditable,
        onOpenSchedule,
      },
    },
    ...sequence.steps.map((step) => {
      const hasOutgoingSteps =
        step.type === 'CONDITION'
          ? step.settings.branches.some(
              (branch) => branch.nextStepIds.length > 0,
            )
          : step.nextStepIds.length > 0;

      return {
        id: step.id,
        type: 'campaign-step',
        position: positionById.get(step.id) ?? { x: 0, y: 120 },
        data: {
          kind: 'STEP' as const,
          step,
          metrics: metricsByStepId.get(step.id),
          isEditable,
          hasOutgoingSteps,
          onSelectStep,
          onAddStep,
        },
      };
    }),
  ];

  return { nodes, edges };
};
