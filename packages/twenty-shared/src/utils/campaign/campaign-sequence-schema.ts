import { z } from 'zod';

import { stepFilterGroupSchema } from '@/workflow/schemas/step-filter-group-schema';
import { stepFilterSchema } from '@/workflow/schemas/step-filter-schema';

const TIME_HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const campaignSendingWindowSchema = z.object({
  daysOfWeek: z
    .array(
      z.union([
        z.literal(0),
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
        z.literal(6),
      ]),
    )
    .min(1),
  startTime: z.string().regex(TIME_HH_MM_PATTERN),
  endTime: z.string().regex(TIME_HH_MM_PATTERN),
});

export const campaignPacingConfigSchema = z.object({
  mode: z.enum(['INTERVAL', 'IMMEDIATE_BATCH']),
  minIntervalSeconds: z.number().int().min(0).max(86_400),
  maxIntervalSeconds: z.number().int().min(0).max(86_400),
  maxSendsPerDayPerChannel: z
    .number()
    .int()
    .min(1)
    .max(100_000)
    .nullable()
    .optional(),
});

export const campaignExitConditionsSchema = z.object({
  stopOnEmailReply: z.boolean(),
  stopOnLinkedInReply: z.boolean(),
  stopOnUnsubscribe: z.boolean(),
  stopOnHardBounce: z.boolean(),
});

export const campaignOpenTrackingPolicySchema = z.object({
  excludePrivacyProxyOpens: z.boolean(),
  excludeSuspectedBots: z.boolean(),
});

export const campaignSendingScheduleSchema = z.object({
  timezone: z.string().min(1),
  windows: z.array(campaignSendingWindowSchema).min(1),
  pacing: campaignPacingConfigSchema,
  exitConditions: campaignExitConditionsSchema,
  openTrackingPolicy: campaignOpenTrackingPolicySchema,
});

export const campaignStepDelaySchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('IMMEDIATE'),
  }),
  z.object({
    mode: z.literal('DURATION'),
    days: z.number().int().min(0).max(365),
    hours: z.number().int().min(0).max(23),
    minutes: z.number().int().min(0).max(59),
    countBusinessDaysOnly: z.boolean(),
  }),
  z.object({
    mode: z.literal('UNTIL_DATE'),
    scheduledDate: z.string().min(1),
  }),
]);

export const campaignStepPositionSchema = z
  .object({
    x: z.number(),
    y: z.number(),
  })
  .nullable();

const campaignStepBaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  position: campaignStepPositionSchema,
  delayBefore: campaignStepDelaySchema,
  nextStepIds: z.array(z.string()),
});

export const campaignSendEmailStepSchema = campaignStepBaseSchema.extend({
  type: z.literal('SEND_EMAIL'),
  settings: z.object({
    senderType: z.enum(['EMAIL_GROUP', 'CONNECTED_ACCOUNT', 'ROTATION_GROUP']),
    fromAddress: z.string().nullable().optional(),
    connectedAccountId: z.string().nullable().optional(),
    rotationGroupId: z.string().nullable().optional(),
    unsubscribeTopicId: z.string().nullable().optional(),
    replyToPreviousStepId: z.string().nullable().optional(),
    subject: z.string(),
    bodyTemplate: z.string(),
    trackOpens: z.boolean(),
    trackClicks: z.boolean(),
  }),
});

export const campaignSendLinkedInConnectionStepSchema =
  campaignStepBaseSchema.extend({
    type: z.literal('SEND_LINKEDIN_CONNECTION'),
    settings: z.object({
      messageChannelId: z.string().nullable().optional(),
      rotationGroupId: z.string().nullable().optional(),
      noteTemplate: z.string().nullable().optional(),
      ifAlreadyConnected: z.enum(['CONTINUE', 'SKIP_TO_NEXT']),
    }),
  });

export const campaignSendLinkedInDmStepSchema = campaignStepBaseSchema.extend({
  type: z.literal('SEND_LINKEDIN_DM'),
  settings: z.object({
    messageChannelId: z.string().nullable().optional(),
    rotationGroupId: z.string().nullable().optional(),
    bodyTemplate: z.string(),
    ifNotConnected: z.enum(['SKIP_STEP', 'FAIL_STEP']),
  }),
});

export const campaignConditionPredicateSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('EMAIL_OPENED'),
    targetStepId: z.string().min(1),
  }),
  z.object({
    kind: z.literal('LINK_CLICKED'),
    targetStepId: z.string().min(1),
    urlContains: z.string().nullable().optional(),
  }),
  z.object({
    kind: z.literal('REPLIED'),
    targetStepId: z.string().nullable().optional(),
    channel: z.enum(['EMAIL', 'LINKEDIN', 'ANY']).optional(),
  }),
  z.object({
    kind: z.literal('LINKEDIN_CONNECTION_ACCEPTED'),
    targetStepId: z.string().min(1),
  }),
  z.object({
    kind: z.literal('HAS_LINKEDIN_PROFILE'),
  }),
  z.object({
    kind: z.literal('PERSON_FIELD_FILTER'),
    stepFilterGroups: z.array(stepFilterGroupSchema),
    stepFilters: z.array(stepFilterSchema),
  }),
  z.object({
    kind: z.literal('ELSE'),
  }),
]);

export const campaignConditionBranchSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  predicate: campaignConditionPredicateSchema,
  nextStepIds: z.array(z.string()),
});

export const campaignConditionStepSchema = campaignStepBaseSchema.extend({
  type: z.literal('CONDITION'),
  settings: z.object({
    branches: z.array(campaignConditionBranchSchema).min(2),
  }),
});

export const campaignWorkflowActionStepSchema = campaignStepBaseSchema.extend({
  type: z.literal('WORKFLOW_ACTION'),
  settings: z.object({
    actionSteps: z
      .array(
        z.looseObject({
          id: z.string().min(1),
          name: z.string(),
          type: z.string().min(1),
          nextStepIds: z.array(z.string()).nullable().optional(),
        }),
      )
      .min(1),
  }),
});

export const campaignStepSchema = z.discriminatedUnion('type', [
  campaignSendEmailStepSchema,
  campaignSendLinkedInConnectionStepSchema,
  campaignSendLinkedInDmStepSchema,
  campaignConditionStepSchema,
  campaignWorkflowActionStepSchema,
]);

export const campaignSequenceDefinitionSchema = z.object({
  schemaVersion: z.number().int().min(1),
  entryStepId: z.string().nullable(),
  steps: z.array(campaignStepSchema),
});
