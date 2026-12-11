import {
  type CampaignConditionBranch,
  type CampaignConditionPredicate,
  type CampaignSendEmailStep,
  type CampaignSendLinkedInConnectionStep,
  type CampaignSendLinkedInDmStep,
  type CampaignSequenceDefinition,
  type CampaignStep,
  type CampaignStepDelay,
  type CampaignStepPosition,
  type StepFilter,
  type StepFilterGroup,
} from '@/types';
import { parseJson } from '@/utils/parseJson';
import { convertEmailBodyInputToEmailDocument } from '@/utils/tiptap/convert-email-body-input-to-email-document';
import { type EmailBodyInput } from '@/utils/tiptap/email-body-input-schema';
import { isDefined } from '@/utils/validation/isDefined';

export const CAMPAIGN_DELEGATED_WORKFLOW_ACTION_TYPES = [
  'CREATE_RECORD',
  'UPDATE_RECORD',
  'DELETE_RECORD',
  'FIND_RECORDS',
  'UPSERT_RECORD',
  'PICK_RECORD',
  'AI_AGENT',
  'CLASSIFY',
  'ITERATOR',
  'FILTER',
  'WAIT_FOR_EVENT',
  'DRAFT_EMAIL',
  'CREATE_CALENDAR_EVENT',
  'HTTP_REQUEST',
  'CODE',
  'LOGIC_FUNCTION',
  'MCP_TOOL',
  'FORM',
  'SEND_CHAT_MESSAGE',
] as const;

export const CAMPAIGN_SUPPORTED_WORKFLOW_ACTION_TYPES = [
  ...CAMPAIGN_DELEGATED_WORKFLOW_ACTION_TYPES,
  'SEND_EMAIL',
  'SEND_LINKEDIN_CONNECTION',
  'SEND_LINKEDIN_DM',
  'IF_ELSE',
  'DELAY',
  'EMPTY',
] as const;

export type WorkflowTriggerLike = {
  name?: string;
  type: string;
  nextStepIds?: string[] | null;
  position?: CampaignStepPosition | null;
  settings?: Record<string, unknown>;
};

export type WorkflowStepLike = {
  id: string;
  name: string;
  type: string;
  valid?: boolean;
  position?: CampaignStepPosition | null;
  nextStepIds?: string[] | null;
  settings?: {
    delayBefore?: CampaignStepDelay;
    input?: Record<string, unknown>;
    outputSchema?: Record<string, unknown>;
    errorHandlingOptions?: {
      retryOnFailure?: { value: number };
      continueOnFailure?: { value: boolean };
    };
  };
};

type WorkflowIfElseBranchLike = {
  id: string;
  nextStepIds?: string[];
  filterGroupId?: string;
  label?: string;
  campaignPredicate?: CampaignConditionPredicate;
};

const DEFAULT_ERROR_HANDLING_OPTIONS = {
  retryOnFailure: { value: 0 },
  continueOnFailure: { value: false },
};

const isNonEmptyStr = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

// The workflow editor saves unversioned documents, which the campaign renderer rejects.
export const convertWorkflowEmailBodyToBodyTemplate = (
  body: unknown,
): string => {
  if (typeof body !== 'string') {
    return '';
  }

  const document = parseJson<EmailBodyInput>(body);

  return document?.type === 'doc'
    ? JSON.stringify(convertEmailBodyInputToEmailDocument(document))
    : body;
};

const normalizeDelay = (
  delay: CampaignStepDelay | undefined,
): CampaignStepDelay => delay ?? { mode: 'IMMEDIATE' };

// Carries overflow so the result fits the sequence schema (hours < 24, minutes < 60).
const buildDurationDelay = ({
  days,
  hours,
  minutes,
  countBusinessDaysOnly,
}: {
  days: number;
  hours: number;
  minutes: number;
  countBusinessDaysOnly: boolean;
}): CampaignStepDelay => {
  const totalMinutes = Math.ceil(days * 1440 + hours * 60 + minutes);

  if (totalMinutes === 0) {
    return { mode: 'IMMEDIATE' };
  }

  return {
    mode: 'DURATION',
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
    countBusinessDaysOnly,
  };
};

const extractDelayFromWorkflowDelayStep = (
  step: WorkflowStepLike,
): CampaignStepDelay => {
  const input = step.settings?.input ?? {};

  if (
    input.delayType === 'SCHEDULED_DATE' &&
    isNonEmptyStr(input.scheduledDateTime)
  ) {
    return {
      mode: 'UNTIL_DATE',
      scheduledDate: input.scheduledDateTime,
    };
  }

  const duration = (input.duration ?? {}) as {
    days?: number | string;
    hours?: number | string;
    minutes?: number | string;
    seconds?: number | string;
  };

  const toAmount = (value: number | string | undefined) =>
    Math.max(0, Number(value) || 0);

  return buildDurationDelay({
    days: toAmount(duration.days),
    hours: toAmount(duration.hours),
    minutes: toAmount(duration.minutes) + toAmount(duration.seconds) / 60,
    countBusinessDaysOnly: false,
  });
};

const mergeDelays = (
  first: CampaignStepDelay,
  second: CampaignStepDelay,
): CampaignStepDelay => {
  if (first.mode === 'IMMEDIATE') {
    return second;
  }
  if (second.mode === 'IMMEDIATE') {
    return first;
  }
  if (first.mode === 'DURATION' && second.mode === 'DURATION') {
    return buildDurationDelay({
      days: first.days + second.days,
      hours: first.hours + second.hours,
      minutes: first.minutes + second.minutes,
      countBusinessDaysOnly:
        first.countBusinessDaysOnly || second.countBusinessDaysOnly,
    });
  }

  return second;
};

const collectBranchFilterSubtree = ({
  rootFilterGroupId,
  allGroups,
  allFilters,
}: {
  rootFilterGroupId: string;
  allGroups: StepFilterGroup[];
  allFilters: StepFilter[];
}): { stepFilterGroups: StepFilterGroup[]; stepFilters: StepFilter[] } => {
  const groupIds = new Set<string>([rootFilterGroupId]);
  let expanded = true;

  while (expanded) {
    expanded = false;
    for (const group of allGroups) {
      if (
        isDefined(group.parentStepFilterGroupId) &&
        groupIds.has(group.parentStepFilterGroupId) &&
        !groupIds.has(group.id)
      ) {
        groupIds.add(group.id);
        expanded = true;
      }
    }
  }

  return {
    stepFilterGroups: allGroups.filter((group) => groupIds.has(group.id)),
    stepFilters: allFilters.filter((filter) =>
      groupIds.has(filter.stepFilterGroupId),
    ),
  };
};

export const findUnsupportedCampaignWorkflowSteps = (
  steps: WorkflowStepLike[] | null | undefined,
): Array<{ id: string; name: string; type: string }> => {
  const supported = new Set<string>(CAMPAIGN_SUPPORTED_WORKFLOW_ACTION_TYPES);

  return (steps ?? [])
    .filter((step) => !supported.has(step.type))
    .map((step) => ({
      id: step.id,
      name: step.name,
      type: step.type,
    }));
};

const isDelegatedActionType = (type: string): boolean =>
  (CAMPAIGN_DELEGATED_WORKFLOW_ACTION_TYPES as readonly string[]).includes(
    type,
  );

// A loop runs inside one workflow run, so its body is not part of the campaign graph.
const collectLoopBodySteps = ({
  iteratorStep,
  stepById,
}: {
  iteratorStep: WorkflowStepLike;
  stepById: Map<string, WorkflowStepLike>;
}): WorkflowStepLike[] => {
  const visited = new Set([iteratorStep.id]);
  const bodySteps: WorkflowStepLike[] = [];
  const pendingStepIds = [
    ...((iteratorStep.settings?.input?.initialLoopStepIds as
      | string[]
      | undefined) ?? []),
  ];

  while (pendingStepIds.length > 0) {
    const stepId = pendingStepIds.shift() as string;
    const step = stepById.get(stepId);

    if (visited.has(stepId) || !isDefined(step)) {
      continue;
    }

    visited.add(stepId);
    bodySteps.push(step);
    pendingStepIds.push(
      ...(step.nextStepIds ?? []),
      ...((step.settings?.input?.initialLoopStepIds as string[] | undefined) ??
        []),
    );
  }

  return bodySteps;
};

export const convertWorkflowVersionToCampaignSequence = ({
  trigger,
  steps,
}: {
  trigger: WorkflowTriggerLike | null | undefined;
  steps: WorkflowStepLike[] | null | undefined;
}): CampaignSequenceDefinition => {
  const rawSteps = steps ?? [];
  const stepById = new Map(rawSteps.map((step) => [step.id, step]));

  const loopBodyStepsByIteratorId = new Map(
    rawSteps
      .filter((step) => step.type === 'ITERATOR')
      .map((iteratorStep) => [
        iteratorStep.id,
        collectLoopBodySteps({ iteratorStep, stepById }),
      ]),
  );
  const loopBodyStepIds = new Set(
    [...loopBodyStepsByIteratorId.values()].flat().map((step) => step.id),
  );

  // Collapse EMPTY placeholders and standalone DELAY nodes onto their target step's delayBefore
  const delayStepIdsByTargetId = new Map<string, Set<string>>();

  const resolveNextStepIds = (
    rawNextStepIds: string[] | null | undefined,
    visited = new Set<string>(),
  ): string[] => {
    const resolved: string[] = [];

    for (const nextId of rawNextStepIds ?? []) {
      if (visited.has(nextId)) {
        continue;
      }
      const nextStep = stepById.get(nextId);
      if (!isDefined(nextStep)) {
        continue;
      }

      if (nextStep.type === 'EMPTY') {
        const nextVisited = new Set(visited);
        nextVisited.add(nextId);
        resolved.push(...resolveNextStepIds(nextStep.nextStepIds, nextVisited));
        continue;
      }

      if (nextStep.type === 'DELAY') {
        const nextVisited = new Set(visited);
        nextVisited.add(nextId);
        const targetIds = resolveNextStepIds(nextStep.nextStepIds, nextVisited);

        for (const targetId of targetIds) {
          const delayStepIds =
            delayStepIdsByTargetId.get(targetId) ?? new Set<string>();

          delayStepIdsByTargetId.set(targetId, delayStepIds.add(nextId));
          resolved.push(targetId);
        }
        continue;
      }

      resolved.push(nextId);
    }

    return resolved;
  };

  const entryStepIds = resolveNextStepIds(trigger?.nextStepIds);
  const convertedSteps: CampaignStep[] = [];

  // Steps are stored in creation order, so a DELAY's parent can come after its target.
  for (const step of rawSteps) {
    resolveNextStepIds(step.nextStepIds);

    for (const branch of (step.settings?.input?.branches ??
      []) as WorkflowIfElseBranchLike[]) {
      resolveNextStepIds(branch.nextStepIds);
    }
  }

  const getInheritedDelay = (stepId: string): CampaignStepDelay =>
    [...(delayStepIdsByTargetId.get(stepId) ?? [])]
      .map((delayStepId) => stepById.get(delayStepId))
      .filter(isDefined)
      .map(extractDelayFromWorkflowDelayStep)
      .reduce<CampaignStepDelay>(mergeDelays, { mode: 'IMMEDIATE' });

  for (const step of rawSteps) {
    if (
      step.type === 'EMPTY' ||
      step.type === 'DELAY' ||
      loopBodyStepIds.has(step.id)
    ) {
      continue;
    }

    const input = step.settings?.input ?? {};
    const stepDelay = mergeDelays(
      getInheritedDelay(step.id),
      normalizeDelay(step.settings?.delayBefore),
    );
    const nextStepIds = resolveNextStepIds(step.nextStepIds);

    if (step.type === 'SEND_EMAIL') {
      const fromAddress = isNonEmptyStr(input.fromAddress)
        ? input.fromAddress
        : isNonEmptyStr(input.fromHandle)
          ? input.fromHandle
          : null;
      const connectedAccountId = isNonEmptyStr(input.connectedAccountId)
        ? input.connectedAccountId
        : null;
      const rotationGroupId = isNonEmptyStr(input.rotationGroupId)
        ? input.rotationGroupId
        : null;
      const senderType =
        input.senderType === 'ROTATION_GROUP' ||
        input.senderType === 'CONNECTED_ACCOUNT' ||
        input.senderType === 'EMAIL_GROUP'
          ? input.senderType
          : isDefined(rotationGroupId)
            ? 'ROTATION_GROUP'
            : isDefined(connectedAccountId)
              ? 'CONNECTED_ACCOUNT'
              : 'EMAIL_GROUP';

      const emailStep: CampaignSendEmailStep = {
        id: step.id,
        type: 'SEND_EMAIL',
        name: step.name || 'Send Email',
        position: step.position ?? null,
        delayBefore: stepDelay,
        nextStepIds,
        settings: {
          senderType,
          fromAddress,
          connectedAccountId,
          ...(isDefined(rotationGroupId) ? { rotationGroupId } : {}),
          unsubscribeTopicId: isNonEmptyStr(input.unsubscribeTopicId)
            ? input.unsubscribeTopicId
            : null,
          replyToPreviousStepId: isNonEmptyStr(input.replyToPreviousStepId)
            ? input.replyToPreviousStepId
            : null,
          subject: typeof input.subject === 'string' ? input.subject : '',
          bodyTemplate: convertWorkflowEmailBodyToBodyTemplate(input.body),
          trackOpens:
            typeof input.trackOpens === 'boolean' ? input.trackOpens : true,
          trackClicks:
            typeof input.trackClicks === 'boolean' ? input.trackClicks : true,
        },
      };

      convertedSteps.push(emailStep);
      continue;
    }

    if (step.type === 'SEND_LINKEDIN_CONNECTION') {
      const linkedInConnectionStep: CampaignSendLinkedInConnectionStep = {
        id: step.id,
        type: 'SEND_LINKEDIN_CONNECTION',
        name: step.name || 'LinkedIn Connection Request',
        position: step.position ?? null,
        delayBefore: stepDelay,
        nextStepIds,
        settings: {
          messageChannelId: isNonEmptyStr(input.messageChannelId)
            ? input.messageChannelId
            : null,
          ...(isNonEmptyStr(input.rotationGroupId)
            ? { rotationGroupId: input.rotationGroupId }
            : {}),
          noteTemplate: typeof input.note === 'string' ? input.note : null,
          ifAlreadyConnected:
            input.ifAlreadyConnected === 'CONTINUE'
              ? 'CONTINUE'
              : 'SKIP_TO_NEXT',
        },
      };

      convertedSteps.push(linkedInConnectionStep);
      continue;
    }

    if (step.type === 'SEND_LINKEDIN_DM') {
      const linkedInDmStep: CampaignSendLinkedInDmStep = {
        id: step.id,
        type: 'SEND_LINKEDIN_DM',
        name: step.name || 'Send LinkedIn Message',
        position: step.position ?? null,
        delayBefore: stepDelay,
        nextStepIds,
        settings: {
          messageChannelId: isNonEmptyStr(input.messageChannelId)
            ? input.messageChannelId
            : null,
          ...(isNonEmptyStr(input.rotationGroupId)
            ? { rotationGroupId: input.rotationGroupId }
            : {}),
          bodyTemplate: typeof input.message === 'string' ? input.message : '',
          ifNotConnected:
            input.ifNotConnected === 'FAIL_STEP' ? 'FAIL_STEP' : 'SKIP_STEP',
        },
      };

      convertedSteps.push(linkedInDmStep);
      continue;
    }

    if (isDelegatedActionType(step.type)) {
      convertedSteps.push({
        id: step.id,
        type: 'WORKFLOW_ACTION',
        name: step.name || step.type,
        position: step.position ?? null,
        delayBefore: stepDelay,
        nextStepIds,
        settings: {
          actionSteps: [
            step,
            ...(loopBodyStepsByIteratorId.get(step.id) ?? []),
          ],
        },
      });
      continue;
    }

    if (step.type === 'IF_ELSE') {
      const rawBranches = (input.branches ?? []) as WorkflowIfElseBranchLike[];
      const allGroups = (input.stepFilterGroups ?? []) as StepFilterGroup[];
      const allFilters = (input.stepFilters ?? []) as StepFilter[];

      const branches: CampaignConditionBranch[] = rawBranches.map(
        (branch, index) => {
          const branchNextStepIds = resolveNextStepIds(branch.nextStepIds);
          const isElse =
            !isDefined(branch.filterGroupId) &&
            (!isDefined(branch.campaignPredicate) ||
              branch.campaignPredicate.kind === 'ELSE');

          if (isElse) {
            return {
              id: branch.id,
              label: branch.label || 'Else',
              predicate: { kind: 'ELSE' },
              nextStepIds: branchNextStepIds,
            };
          }

          if (isDefined(branch.campaignPredicate)) {
            return {
              id: branch.id,
              label: branch.label || (index === 0 ? 'If' : `Else if ${index}`),
              predicate: branch.campaignPredicate,
              nextStepIds: branchNextStepIds,
            };
          }

          const subtree = isDefined(branch.filterGroupId)
            ? collectBranchFilterSubtree({
                rootFilterGroupId: branch.filterGroupId,
                allGroups,
                allFilters,
              })
            : { stepFilterGroups: [], stepFilters: [] };

          const configuredFilters = subtree.stepFilters.filter((filter) =>
            isNonEmptyStr(filter.stepOutputKey),
          );

          if (configuredFilters.length === 0) {
            const firstEmailStep = rawSteps.find(
              (candidate) =>
                candidate.type === 'SEND_EMAIL' && candidate.id !== step.id,
            );

            return {
              id: branch.id,
              label: branch.label || (index === 0 ? 'If' : `Else if ${index}`),
              predicate: isDefined(firstEmailStep)
                ? { kind: 'EMAIL_OPENED', targetStepId: firstEmailStep.id }
                : { kind: 'HAS_LINKEDIN_PROFILE' },
              nextStepIds: branchNextStepIds,
            };
          }

          return {
            id: branch.id,
            label: branch.label || (index === 0 ? 'If' : `Else if ${index}`),
            predicate: {
              kind: 'PERSON_FIELD_FILTER',
              stepFilterGroups: subtree.stepFilterGroups,
              stepFilters: configuredFilters,
            },
            nextStepIds: branchNextStepIds,
          };
        },
      );

      if (!branches.some((branch) => branch.predicate.kind === 'ELSE')) {
        branches.push({
          id: `${step.id}-else`,
          label: 'Else',
          predicate: { kind: 'ELSE' },
          nextStepIds: [],
        });
      }

      convertedSteps.push({
        id: step.id,
        type: 'CONDITION',
        name: step.name || 'If / Else',
        position: step.position ?? null,
        delayBefore: stepDelay,
        nextStepIds: [],
        settings: { branches },
      });
    }
  }

  const resolveReplySubject = (
    step: CampaignSendEmailStep,
    visited = new Set<string>(),
  ): string => {
    const parentId = step.settings.replyToPreviousStepId;

    if (step.settings.subject.trim() !== '' || !isDefined(parentId)) {
      return step.settings.subject;
    }

    const parent = convertedSteps.find(
      (candidate): candidate is CampaignSendEmailStep =>
        candidate.id === parentId && candidate.type === 'SEND_EMAIL',
    );

    if (!isDefined(parent) || visited.has(parentId)) {
      return '';
    }

    const parentSubject = resolveReplySubject(parent, visited.add(parentId));

    return /^re:/i.test(parentSubject) ? parentSubject : `Re: ${parentSubject}`;
  };

  for (const step of convertedSteps) {
    if (step.type === 'SEND_EMAIL') {
      step.settings.subject = resolveReplySubject(step);
    }
  }

  const validStepIds = new Set(convertedSteps.map((step) => step.id));
  const entryStepId = entryStepIds.find((id) => validStepIds.has(id)) ?? null;

  return {
    schemaVersion: 1,
    entryStepId,
    steps: convertedSteps,
  };
};

// A record trigger is what makes the contact selectable as a variable in action steps.
export const buildCampaignTriggerSettings = () => ({
  availability: {
    type: 'SINGLE_RECORD' as const,
    objectNameSingular: 'person',
  },
  outputSchema: {},
  icon: 'IconUsers',
});

export const convertCampaignSequenceToWorkflowVersionContent = ({
  sequence,
  triggerName = 'Campaign Audience',
}: {
  sequence: CampaignSequenceDefinition;
  triggerName?: string;
}): {
  trigger: {
    name: string;
    type: 'MANUAL';
    settings: ReturnType<typeof buildCampaignTriggerSettings>;
    position: CampaignStepPosition;
    nextStepIds: string[];
  };
  steps: WorkflowStepLike[];
} => {
  const trigger = {
    name: triggerName,
    type: 'MANUAL' as const,
    settings: buildCampaignTriggerSettings(),
    position: { x: 0, y: 0 },
    nextStepIds: isDefined(sequence.entryStepId) ? [sequence.entryStepId] : [],
  };

  const steps: WorkflowStepLike[] = sequence.steps.flatMap((step, index) => {
    const position = step.position ?? { x: 0, y: (index + 1) * 160 };

    if (step.type === 'WORKFLOW_ACTION') {
      const actionSteps = step.settings.actionSteps as WorkflowStepLike[];
      const actionStep = actionSteps[0] as WorkflowStepLike;
      const loopBodySteps = actionSteps.slice(1);

      return [
        {
          ...actionStep,
          name: step.name,
          position,
          nextStepIds: step.nextStepIds,
          settings: { ...actionStep.settings, delayBefore: step.delayBefore },
        },
        ...loopBodySteps,
      ];
    }

    if (step.type === 'SEND_EMAIL') {
      return {
        id: step.id,
        name: step.name,
        type: 'SEND_EMAIL',
        valid: true,
        position,
        nextStepIds: step.nextStepIds,
        settings: {
          delayBefore: step.delayBefore,
          input: {
            connectedAccountId: step.settings.connectedAccountId ?? '',
            rotationGroupId: step.settings.rotationGroupId ?? null,
            fromHandle: step.settings.fromAddress ?? '',
            recipients: { to: '' },
            subject: step.settings.subject,
            body: step.settings.bodyTemplate,
            senderType: step.settings.senderType,
            fromAddress: step.settings.fromAddress ?? null,
            unsubscribeTopicId: step.settings.unsubscribeTopicId ?? null,
            replyToPreviousStepId: step.settings.replyToPreviousStepId ?? null,
            trackOpens: step.settings.trackOpens,
            trackClicks: step.settings.trackClicks,
          },
          outputSchema: {},
          errorHandlingOptions: DEFAULT_ERROR_HANDLING_OPTIONS,
        },
      };
    }

    if (step.type === 'SEND_LINKEDIN_CONNECTION') {
      return {
        id: step.id,
        name: step.name,
        type: 'SEND_LINKEDIN_CONNECTION',
        valid: true,
        position,
        nextStepIds: step.nextStepIds,
        settings: {
          delayBefore: step.delayBefore,
          input: {
            messageChannelId: step.settings.messageChannelId ?? '',
            rotationGroupId: step.settings.rotationGroupId ?? null,
            note: step.settings.noteTemplate ?? '',
            ifAlreadyConnected: step.settings.ifAlreadyConnected,
          },
          outputSchema: {},
          errorHandlingOptions: DEFAULT_ERROR_HANDLING_OPTIONS,
        },
      };
    }

    if (step.type === 'SEND_LINKEDIN_DM') {
      return {
        id: step.id,
        name: step.name,
        type: 'SEND_LINKEDIN_DM',
        valid: true,
        position,
        nextStepIds: step.nextStepIds,
        settings: {
          delayBefore: step.delayBefore,
          input: {
            messageChannelId: step.settings.messageChannelId ?? '',
            rotationGroupId: step.settings.rotationGroupId ?? null,
            message: step.settings.bodyTemplate,
            ifNotConnected: step.settings.ifNotConnected,
          },
          outputSchema: {},
          errorHandlingOptions: DEFAULT_ERROR_HANDLING_OPTIONS,
        },
      };
    }

    const stepFilterGroups: StepFilterGroup[] = [];
    const stepFilters: StepFilter[] = [];

    const branches = step.settings.branches.map((branch) => {
      if (branch.predicate.kind === 'ELSE') {
        return {
          id: branch.id,
          label: branch.label,
          nextStepIds: branch.nextStepIds,
          campaignPredicate: branch.predicate,
        };
      }

      const filterGroupId = `${branch.id}-fg`;

      if (branch.predicate.kind === 'PERSON_FIELD_FILTER') {
        stepFilterGroups.push(...branch.predicate.stepFilterGroups);
        stepFilters.push(...branch.predicate.stepFilters);

        const rootGroup = branch.predicate.stepFilterGroups.find(
          (group) => !isDefined(group.parentStepFilterGroupId),
        );

        return {
          id: branch.id,
          label: branch.label,
          filterGroupId: rootGroup?.id ?? filterGroupId,
          nextStepIds: branch.nextStepIds,
          campaignPredicate: branch.predicate,
        };
      }

      stepFilterGroups.push({
        id: filterGroupId,
        logicalOperator: 'AND' as StepFilterGroup['logicalOperator'],
      });

      return {
        id: branch.id,
        label: branch.label,
        filterGroupId,
        nextStepIds: branch.nextStepIds,
        campaignPredicate: branch.predicate,
      };
    });

    return {
      id: step.id,
      name: step.name,
      type: 'IF_ELSE',
      valid: true,
      position,
      nextStepIds: [],
      settings: {
        delayBefore: step.delayBefore,
        input: {
          stepFilterGroups,
          stepFilters,
          branches,
        },
        outputSchema: {},
        errorHandlingOptions: DEFAULT_ERROR_HANDLING_OPTIONS,
      },
    };
  });

  return { trigger, steps };
};
