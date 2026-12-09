import { v4 as uuidv4 } from 'uuid';

import {
  type CampaignConditionStep,
  type CampaignSendEmailStep,
  type CampaignSendLinkedInConnectionStep,
  type CampaignSendLinkedInDmStep,
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  type CampaignStep,
  type CampaignStepDelay,
  type CampaignStepType,
} from '@/types/CampaignSequence';
import {
  extractLinkedInChannelIdFromCampaignFromAddress,
  isLinkedInCampaignFromAddress,
} from '@/utils/linkedin-campaign-from-address';

export const CAMPAIGN_SEQUENCE_SCHEMA_VERSION = 1;

export const LEGACY_SINGLE_STEP_ID = 'legacy-single-step';

export const DEFAULT_CAMPAIGN_SENDING_SCHEDULE: CampaignSendingSchedule = {
  timezone: 'UTC',
  windows: [
    {
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: '09:00',
      endTime: '17:00',
    },
  ],
  pacing: {
    mode: 'INTERVAL',
    minIntervalSeconds: 60,
    maxIntervalSeconds: 180,
    maxSendsPerDayPerChannel: null,
  },
  exitConditions: {
    stopOnEmailReply: true,
    stopOnLinkedInReply: true,
    stopOnUnsubscribe: true,
    stopOnHardBounce: true,
  },
  openTrackingPolicy: {
    excludePrivacyProxyOpens: true,
    excludeSuspectedBots: true,
  },
};

export const buildDefaultCampaignSendingSchedule = (
  timezone = 'UTC',
): CampaignSendingSchedule => ({
  ...DEFAULT_CAMPAIGN_SENDING_SCHEDULE,
  timezone,
  windows: DEFAULT_CAMPAIGN_SENDING_SCHEDULE.windows.map((window) => ({
    ...window,
    daysOfWeek: [...window.daysOfWeek],
  })),
  pacing: { ...DEFAULT_CAMPAIGN_SENDING_SCHEDULE.pacing },
  exitConditions: { ...DEFAULT_CAMPAIGN_SENDING_SCHEDULE.exitConditions },
  openTrackingPolicy: {
    ...DEFAULT_CAMPAIGN_SENDING_SCHEDULE.openTrackingPolicy,
  },
});

export const buildDefaultCampaignStep = ({
  type,
  id = uuidv4(),
  isEntryStep = false,
  upstreamStepId,
}: {
  type: Exclude<CampaignStepType, 'WORKFLOW_ACTION'>;
  id?: string;
  isEntryStep?: boolean;
  upstreamStepId?: string;
}): CampaignStep => {
  const delayBefore: CampaignStepDelay = isEntryStep
    ? { mode: 'IMMEDIATE' }
    : {
        mode: 'DURATION',
        days: 2,
        hours: 0,
        minutes: 0,
        countBusinessDaysOnly: false,
      };

  switch (type) {
    case 'SEND_EMAIL':
      return {
        id,
        type: 'SEND_EMAIL',
        name: 'Send Email',
        position: null,
        delayBefore,
        nextStepIds: [],
        settings: {
          senderType: 'EMAIL_GROUP',
          fromAddress: null,
          connectedAccountId: null,
          unsubscribeTopicId: null,
          replyToPreviousStepId: null,
          subject: '',
          bodyTemplate: '',
          trackOpens: true,
          trackClicks: true,
        },
      } satisfies CampaignSendEmailStep;

    case 'SEND_LINKEDIN_CONNECTION':
      return {
        id,
        type: 'SEND_LINKEDIN_CONNECTION',
        name: 'LinkedIn Connection',
        position: null,
        delayBefore,
        nextStepIds: [],
        settings: {
          messageChannelId: null,
          noteTemplate: '',
          ifAlreadyConnected: 'CONTINUE',
        },
      } satisfies CampaignSendLinkedInConnectionStep;

    case 'SEND_LINKEDIN_DM':
      return {
        id,
        type: 'SEND_LINKEDIN_DM',
        name: 'LinkedIn Message',
        position: null,
        delayBefore,
        nextStepIds: [],
        settings: {
          messageChannelId: null,
          bodyTemplate: '',
          ifNotConnected: 'SKIP_STEP',
        },
      } satisfies CampaignSendLinkedInDmStep;

    case 'CONDITION':
      return {
        id,
        type: 'CONDITION',
        name: 'Condition',
        position: null,
        delayBefore,
        nextStepIds: [],
        settings: {
          branches: [
            {
              id: uuidv4(),
              label: 'Opened email',
              predicate: {
                kind: 'EMAIL_OPENED',
                targetStepId: upstreamStepId ?? '',
              },
              nextStepIds: [],
            },
            {
              id: uuidv4(),
              label: 'Else',
              predicate: {
                kind: 'ELSE',
              },
              nextStepIds: [],
            },
          ],
        },
      } satisfies CampaignConditionStep;
  }
};

export const buildDefaultOneStepEmailSequence = (args?: {
  fromAddress?: string | null;
  subject?: string | null;
  bodyTemplate?: string | null;
  unsubscribeTopicId?: string | null;
  stepId?: string;
}): CampaignSequenceDefinition => {
  const stepId = args?.stepId ?? uuidv4();
  const emailStep: CampaignSendEmailStep = {
    id: stepId,
    type: 'SEND_EMAIL',
    name: 'Send Email',
    position: null,
    delayBefore: { mode: 'IMMEDIATE' },
    nextStepIds: [],
    settings: {
      senderType: 'EMAIL_GROUP',
      fromAddress: args?.fromAddress ?? null,
      connectedAccountId: null,
      unsubscribeTopicId: args?.unsubscribeTopicId ?? null,
      replyToPreviousStepId: null,
      subject: args?.subject ?? '',
      bodyTemplate: args?.bodyTemplate ?? '',
      trackOpens: true,
      trackClicks: true,
    },
  };

  return {
    schemaVersion: CAMPAIGN_SEQUENCE_SCHEMA_VERSION,
    entryStepId: stepId,
    steps: [emailStep],
  };
};

export const convertLegacyDraftToOneStepSequence = ({
  fromAddress,
  subject,
  bodyTemplate,
  unsubscribeTopicId,
  stepId = uuidv4(),
}: {
  fromAddress?: string | null;
  subject?: string | null;
  bodyTemplate?: string | null;
  unsubscribeTopicId?: string | null;
  stepId?: string;
}): CampaignSequenceDefinition => {
  if (isLinkedInCampaignFromAddress(fromAddress)) {
    const messageChannelId =
      extractLinkedInChannelIdFromCampaignFromAddress(fromAddress);
    const linkedInStep: CampaignSendLinkedInDmStep = {
      id: stepId,
      type: 'SEND_LINKEDIN_DM',
      name: 'LinkedIn Message',
      position: null,
      delayBefore: { mode: 'IMMEDIATE' },
      nextStepIds: [],
      settings: {
        messageChannelId,
        bodyTemplate: bodyTemplate ?? '',
        ifNotConnected: 'SKIP_STEP',
      },
    };

    return {
      schemaVersion: CAMPAIGN_SEQUENCE_SCHEMA_VERSION,
      entryStepId: stepId,
      steps: [linkedInStep],
    };
  }

  return buildDefaultOneStepEmailSequence({
    fromAddress,
    subject,
    bodyTemplate,
    unsubscribeTopicId,
    stepId,
  });
};

export const getCampaignStepOutgoingStepIds = (
  step: CampaignStep,
): string[] => {
  if (step.type === 'CONDITION') {
    return (
      step.settings?.branches?.flatMap((branch) => branch.nextStepIds ?? []) ??
      []
    );
  }

  return step.nextStepIds ?? [];
};

export const getCampaignStepAncestors = ({
  sequence,
  stepId,
}: {
  sequence: CampaignSequenceDefinition;
  stepId: string;
}): CampaignStep[] => {
  const parentsByStepId = new Map<string, string[]>();

  for (const step of sequence.steps) {
    for (const childId of getCampaignStepOutgoingStepIds(step)) {
      const existing = parentsByStepId.get(childId) ?? [];

      existing.push(step.id);
      parentsByStepId.set(childId, existing);
    }
  }

  const visited = new Set<string>();
  const queue = [...(parentsByStepId.get(stepId) ?? [])];

  while (queue.length > 0) {
    const currentId = queue.shift();

    if (!currentId || visited.has(currentId)) {
      continue;
    }

    visited.add(currentId);

    for (const parentId of parentsByStepId.get(currentId) ?? []) {
      if (!visited.has(parentId)) {
        queue.push(parentId);
      }
    }
  }

  return sequence.steps.filter((step) => visited.has(step.id));
};

export const formatCampaignStepDelayLabel = (
  delayBefore: CampaignStepDelay,
): string => {
  if (delayBefore.mode === 'IMMEDIATE') {
    return 'Immediately';
  }

  if (delayBefore.mode === 'UNTIL_DATE') {
    return `Until ${delayBefore.scheduledDate}`;
  }

  const parts: string[] = [];

  if (delayBefore.days > 0) {
    parts.push(`${delayBefore.days}d`);
  }

  if (delayBefore.hours > 0) {
    parts.push(`${delayBefore.hours}h`);
  }

  if (delayBefore.minutes > 0) {
    parts.push(`${delayBefore.minutes}m`);
  }

  if (parts.length === 0) {
    return 'Immediately';
  }

  const suffix = delayBefore.countBusinessDaysOnly ? ' (biz days)' : '';

  return `Wait ${parts.join(' ')}${suffix}`;
};
