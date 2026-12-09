import {
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  type CampaignStep,
} from '@/types/CampaignSequence';
import {
  getCampaignStepAncestors,
  getCampaignStepOutgoingStepIds,
} from '@/utils/campaign/build-default-campaign-sequence.util';
import {
  campaignSendingScheduleSchema,
  campaignSequenceDefinitionSchema,
} from '@/utils/campaign/campaign-sequence-schema';

// A loop runs inside one workflow run, where pacing and campaign signals do not apply.
const PACED_STEP_TYPES = [
  'SEND_EMAIL',
  'SEND_LINKEDIN_CONNECTION',
  'SEND_LINKEDIN_DM',
  'IF_ELSE',
  'DELAY',
];

export type CampaignSequenceValidationIssueCode =
  | 'INVALID_SEQUENCE_SCHEMA'
  | 'INVALID_SCHEDULE_SCHEMA'
  | 'EMPTY_SEQUENCE'
  | 'MISSING_ENTRY_STEP'
  | 'DUPLICATE_STEP_ID'
  | 'DANGLING_NEXT_STEP'
  | 'CYCLE_DETECTED'
  | 'PARALLEL_STEPS_NOT_SUPPORTED'
  | 'INVALID_CONDITION_BRANCHES'
  | 'UNSUPPORTED_LOOP_STEP'
  | 'MISSING_CONDITION_TARGET_STEP'
  | 'INVALID_CONDITION_TARGET_STEP'
  | 'INVALID_REPLY_THREAD_TARGET'
  | 'INVALID_WINDOW_TIME_RANGE'
  | 'INVALID_PACING_INTERVAL_RANGE'
  | 'INVALID_TIMEZONE'
  | 'MISSING_EMAIL_SENDER'
  | 'MISSING_EMAIL_SUBJECT'
  | 'MISSING_EMAIL_BODY'
  | 'MISSING_LINKEDIN_CHANNEL'
  | 'MISSING_LINKEDIN_BODY'
  | 'LINKEDIN_NOTE_TOO_LONG';

export type CampaignSequenceValidationIssue = {
  code: CampaignSequenceValidationIssueCode;
  stepId?: string;
  message: string;
};

export const LINKEDIN_CONNECTION_NOTE_MAX_LENGTH = 300;

const parseTimeToMinutes = (time: string): number => {
  const [hoursStr, minutesStr] = time.split(':');

  return Number(hoursStr) * 60 + Number(minutesStr);
};

const isValidIanaTimezone = (timezone: string): boolean => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });

    return true;
  } catch {
    return false;
  }
};

export const validateCampaignSendingSchedule = (
  schedule: CampaignSendingSchedule,
): CampaignSequenceValidationIssue[] => {
  const parsed = campaignSendingScheduleSchema.safeParse(schedule);

  if (!parsed.success) {
    return [
      {
        code: 'INVALID_SCHEDULE_SCHEMA',
        message: parsed.error.issues[0]?.message ?? 'Invalid sending schedule',
      },
    ];
  }

  const issues: CampaignSequenceValidationIssue[] = [];

  if (!isValidIanaTimezone(schedule.timezone)) {
    issues.push({
      code: 'INVALID_TIMEZONE',
      message: `Invalid timezone "${schedule.timezone}"`,
    });
  }

  for (const window of schedule.windows) {
    if (
      parseTimeToMinutes(window.endTime) <= parseTimeToMinutes(window.startTime)
    ) {
      issues.push({
        code: 'INVALID_WINDOW_TIME_RANGE',
        message: `Sending window end time (${window.endTime}) must be after start time (${window.startTime})`,
      });
    }
  }

  if (schedule.pacing.maxIntervalSeconds < schedule.pacing.minIntervalSeconds) {
    issues.push({
      code: 'INVALID_PACING_INTERVAL_RANGE',
      message:
        'Maximum send interval must be greater than or equal to minimum send interval',
    });
  }

  return issues;
};

export const validateCampaignSequence = ({
  sequence,
  requireExecutableSteps = false,
}: {
  sequence: CampaignSequenceDefinition;
  requireExecutableSteps?: boolean;
}): CampaignSequenceValidationIssue[] => {
  const parsed = campaignSequenceDefinitionSchema.safeParse(sequence);

  if (!parsed.success) {
    return [
      {
        code: 'INVALID_SEQUENCE_SCHEMA',
        message:
          parsed.error.issues[0]?.message ?? 'Invalid sequence definition',
      },
    ];
  }

  const issues: CampaignSequenceValidationIssue[] = [];

  if (sequence.steps.length === 0) {
    issues.push({
      code: 'EMPTY_SEQUENCE',
      message: 'Sequence must contain at least one step',
    });

    return issues;
  }

  const stepById = new Map<string, CampaignStep>();

  for (const step of sequence.steps) {
    if (stepById.has(step.id)) {
      issues.push({
        code: 'DUPLICATE_STEP_ID',
        stepId: step.id,
        message: `Duplicate step ID "${step.id}"`,
      });
    } else {
      stepById.set(step.id, step);
    }
  }

  if (!sequence.entryStepId || !stepById.has(sequence.entryStepId)) {
    issues.push({
      code: 'MISSING_ENTRY_STEP',
      message: 'Sequence entry step is missing or invalid',
    });
  }

  for (const step of sequence.steps) {
    for (const nextId of getCampaignStepOutgoingStepIds(step)) {
      if (!stepById.has(nextId)) {
        issues.push({
          code: 'DANGLING_NEXT_STEP',
          stepId: step.id,
          message: `Step "${step.name}" points to missing step "${nextId}"`,
        });
      }
    }
  }

  // Detect cycles via 3-color DFS
  const visitState = new Map<string, 'VISITING' | 'VISITED'>();
  let cycleFound = false;

  const dfs = (stepId: string) => {
    if (cycleFound) {
      return;
    }

    visitState.set(stepId, 'VISITING');

    const step = stepById.get(stepId);

    if (step) {
      for (const nextId of getCampaignStepOutgoingStepIds(step)) {
        const nextState = visitState.get(nextId);

        if (nextState === 'VISITING') {
          cycleFound = true;
          issues.push({
            code: 'CYCLE_DETECTED',
            stepId,
            message: 'Campaign sequence cannot contain cycles',
          });

          return;
        }

        if (!nextState && stepById.has(nextId)) {
          dfs(nextId);
        }
      }
    }

    visitState.set(stepId, 'VISITED');
  };

  for (const step of sequence.steps) {
    if (!visitState.has(step.id)) {
      dfs(step.id);
    }
  }

  for (const step of sequence.steps) {
    const ancestors = getCampaignStepAncestors({ sequence, stepId: step.id });
    const ancestorById = new Map(
      ancestors.map((ancestor) => [ancestor.id, ancestor]),
    );

    if (step.type === 'CONDITION') {
      const branches = step.settings.branches;
      const lastBranch = branches[branches.length - 1];

      if (!lastBranch || lastBranch.predicate.kind !== 'ELSE') {
        issues.push({
          code: 'INVALID_CONDITION_BRANCHES',
          stepId: step.id,
          message: `Condition "${step.name}" must end with an Else branch`,
        });
      }

      for (const branch of branches) {
        const predicate = branch.predicate;

        if (
          predicate.kind === 'EMAIL_OPENED' ||
          predicate.kind === 'LINK_CLICKED'
        ) {
          if (!predicate.targetStepId) {
            if (requireExecutableSteps) {
              issues.push({
                code: 'MISSING_CONDITION_TARGET_STEP',
                stepId: step.id,
                message: `Condition "${step.name}" must select an upstream email step`,
              });
            }
          } else {
            const target = ancestorById.get(predicate.targetStepId);

            if (!target || target.type !== 'SEND_EMAIL') {
              issues.push({
                code: 'INVALID_CONDITION_TARGET_STEP',
                stepId: step.id,
                message: `Condition "${step.name}" references an invalid email step`,
              });
            }
          }
        }

        if (predicate.kind === 'LINKEDIN_CONNECTION_ACCEPTED') {
          if (!predicate.targetStepId) {
            if (requireExecutableSteps) {
              issues.push({
                code: 'MISSING_CONDITION_TARGET_STEP',
                stepId: step.id,
                message: `Condition "${step.name}" must select an upstream LinkedIn connection step`,
              });
            }
          } else {
            const target = ancestorById.get(predicate.targetStepId);

            if (!target || target.type !== 'SEND_LINKEDIN_CONNECTION') {
              issues.push({
                code: 'INVALID_CONDITION_TARGET_STEP',
                stepId: step.id,
                message: `Condition "${step.name}" references an invalid LinkedIn connection step`,
              });
            }
          }
        }
      }
    }

    const nextStepIdGroups =
      step.type === 'CONDITION'
        ? step.settings.branches.map((branch) => branch.nextStepIds)
        : [step.nextStepIds];

    if (nextStepIdGroups.some((nextStepIds) => nextStepIds.length > 1)) {
      issues.push({
        code: 'PARALLEL_STEPS_NOT_SUPPORTED',
        stepId: step.id,
        message: `Step "${step.name}" can only be followed by one step`,
      });
    }

    if (
      step.type === 'WORKFLOW_ACTION' &&
      step.settings.actionSteps
        .slice(1)
        .some((loopStep) => PACED_STEP_TYPES.includes(loopStep.type))
    ) {
      issues.push({
        code: 'UNSUPPORTED_LOOP_STEP',
        stepId: step.id,
        message: `Iterator "${step.name}" cannot contain outreach steps or conditions`,
      });
    }

    if (step.type === 'SEND_EMAIL') {
      if (step.settings.replyToPreviousStepId) {
        const parentEmail = ancestorById.get(
          step.settings.replyToPreviousStepId,
        );

        if (!parentEmail || parentEmail.type !== 'SEND_EMAIL') {
          issues.push({
            code: 'INVALID_REPLY_THREAD_TARGET',
            stepId: step.id,
            message: `Step "${step.name}" reply-thread target must be an upstream email step`,
          });
        }
      }

      if (requireExecutableSteps) {
        const hasSender =
          step.settings.senderType === 'EMAIL_GROUP'
            ? Boolean(step.settings.fromAddress?.trim())
            : step.settings.senderType === 'ROTATION_GROUP'
              ? Boolean(step.settings.rotationGroupId?.trim())
              : Boolean(step.settings.connectedAccountId?.trim());

        if (!hasSender) {
          issues.push({
            code: 'MISSING_EMAIL_SENDER',
            stepId: step.id,
            message: `Step "${step.name}" is missing a sender`,
          });
        }

        if (
          !step.settings.replyToPreviousStepId &&
          !step.settings.subject.trim()
        ) {
          issues.push({
            code: 'MISSING_EMAIL_SUBJECT',
            stepId: step.id,
            message: `Step "${step.name}" is missing a subject`,
          });
        }

        if (!step.settings.bodyTemplate.trim()) {
          issues.push({
            code: 'MISSING_EMAIL_BODY',
            stepId: step.id,
            message: `Step "${step.name}" is missing an email body`,
          });
        }
      }
    }

    if (step.type === 'SEND_LINKEDIN_CONNECTION') {
      const note = step.settings.noteTemplate ?? '';

      if (
        !note.includes('{{') &&
        note.length > LINKEDIN_CONNECTION_NOTE_MAX_LENGTH
      ) {
        issues.push({
          code: 'LINKEDIN_NOTE_TOO_LONG',
          stepId: step.id,
          message: `LinkedIn connection note in "${step.name}" exceeds ${LINKEDIN_CONNECTION_NOTE_MAX_LENGTH} characters`,
        });
      }

      if (
        requireExecutableSteps &&
        !step.settings.messageChannelId?.trim() &&
        !step.settings.rotationGroupId?.trim()
      ) {
        issues.push({
          code: 'MISSING_LINKEDIN_CHANNEL',
          stepId: step.id,
          message: `Step "${step.name}" must select a LinkedIn account`,
        });
      }
    }

    if (step.type === 'SEND_LINKEDIN_DM' && requireExecutableSteps) {
      if (
        !step.settings.messageChannelId?.trim() &&
        !step.settings.rotationGroupId?.trim()
      ) {
        issues.push({
          code: 'MISSING_LINKEDIN_CHANNEL',
          stepId: step.id,
          message: `Step "${step.name}" must select a LinkedIn account`,
        });
      }

      if (!step.settings.bodyTemplate.trim()) {
        issues.push({
          code: 'MISSING_LINKEDIN_BODY',
          stepId: step.id,
          message: `Step "${step.name}" is missing a message body`,
        });
      }
    }
  }

  return issues;
};
