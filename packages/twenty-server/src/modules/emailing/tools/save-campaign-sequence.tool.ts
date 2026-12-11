import { Logger } from '@nestjs/common';

import { ToolCategory } from 'twenty-shared/ai';
import {
  type CampaignConditionPredicate,
  type CampaignDayOfWeek,
  type CampaignEmailSenderType,
  type CampaignSequenceDefinition,
  type CampaignStep,
  type CampaignStepDelay,
  type CampaignWorkflowActionDefinition,
} from 'twenty-shared/types';
import {
  CAMPAIGN_SEQUENCE_SCHEMA_VERSION,
  isDefined,
} from 'twenty-shared/utils';

import { DefineTool } from 'src/engine/core-modules/tool-provider/decorators/define-tool.decorator';
import { BaseTool } from 'src/engine/core-modules/tool-provider/interfaces/base-tool.interface';
import { type ToolExecuteArgs } from 'src/engine/core-modules/tool-provider/types/tool-execute-args.type';
import { type ToolOutput } from 'src/engine/core-modules/tool/types/tool-output.type';
import { MESSAGE_CAMPAIGN_WRITE_ACCESS_POLICY } from 'src/modules/emailing/constants/message-campaign-write-access-policy.constant';
import {
  CampaignSequenceLifecycleService,
  type CampaignSendingSchedulePatch,
} from 'src/modules/emailing/sequence/services/campaign-sequence-lifecycle.service';
import { normalizeCampaignEmailBodyTemplate } from 'src/modules/emailing/sequence/utils/normalize-campaign-sequence-for-save.util';
import {
  type SaveCampaignSequenceToolInput,
  saveCampaignSequenceInputSchema,
} from 'src/modules/emailing/tools/save-campaign-sequence-tool.schema';
import { CustomException } from 'src/utils/custom-exception';

const resolveDelay = (
  delayBefore:
    | NonNullable<
        SaveCampaignSequenceToolInput['sequenceDefinition']
      >['steps'][number]['delayBefore']
    | undefined,
): CampaignStepDelay => {
  if (!isDefined(delayBefore)) {
    return { mode: 'IMMEDIATE' };
  }

  if (delayBefore.mode === 'DURATION') {
    return {
      mode: 'DURATION',
      days: delayBefore.days,
      hours: delayBefore.hours,
      minutes: delayBefore.minutes,
      countBusinessDaysOnly: delayBefore.countBusinessDaysOnly,
    };
  }

  return delayBefore;
};

const toCampaignSequenceDefinition = (
  input: NonNullable<SaveCampaignSequenceToolInput['sequenceDefinition']>,
): CampaignSequenceDefinition => {
  const steps: CampaignStep[] = input.steps.map((step) => {
    const delayBefore = resolveDelay(step.delayBefore);
    const position = step.position ?? null;
    const nextStepIds = step.nextStepIds ?? [];

    if (step.type === 'SEND_EMAIL') {
      const rotationGroupId = step.settings.rotationGroupId ?? null;
      const connectedAccountId = step.settings.connectedAccountId ?? null;
      const fromAddress = step.settings.fromAddress ?? null;
      const senderType: CampaignEmailSenderType =
        step.settings.senderType ??
        (isDefined(rotationGroupId)
          ? 'ROTATION_GROUP'
          : isDefined(connectedAccountId)
            ? 'CONNECTED_ACCOUNT'
            : 'EMAIL_GROUP');
      const rawBody = step.settings.body ?? step.settings.bodyTemplate ?? '';
      const { serialized } = normalizeCampaignEmailBodyTemplate(rawBody);

      return {
        id: step.id,
        type: 'SEND_EMAIL',
        name: step.name,
        position,
        delayBefore,
        nextStepIds,
        settings: {
          senderType,
          fromAddress,
          connectedAccountId,
          ...(isDefined(rotationGroupId) ? { rotationGroupId } : {}),
          unsubscribeTopicId: step.settings.unsubscribeTopicId ?? null,
          replyToPreviousStepId: step.settings.replyToPreviousStepId ?? null,
          subject: step.settings.subject ?? '',
          bodyTemplate: serialized,
          trackOpens: step.settings.trackOpens ?? true,
          trackClicks: step.settings.trackClicks ?? true,
        },
      };
    }

    if (step.type === 'SEND_LINKEDIN_CONNECTION') {
      return {
        id: step.id,
        type: 'SEND_LINKEDIN_CONNECTION',
        name: step.name,
        position,
        delayBefore,
        nextStepIds,
        settings: {
          messageChannelId: step.settings.messageChannelId ?? null,
          ...(isDefined(step.settings.rotationGroupId)
            ? { rotationGroupId: step.settings.rotationGroupId }
            : {}),
          noteTemplate:
            step.settings.noteTemplate ?? step.settings.note ?? null,
          ifAlreadyConnected:
            step.settings.ifAlreadyConnected ?? 'SKIP_TO_NEXT',
        },
      };
    }

    if (step.type === 'SEND_LINKEDIN_DM') {
      return {
        id: step.id,
        type: 'SEND_LINKEDIN_DM',
        name: step.name,
        position,
        delayBefore,
        nextStepIds,
        settings: {
          messageChannelId: step.settings.messageChannelId ?? null,
          ...(isDefined(step.settings.rotationGroupId)
            ? { rotationGroupId: step.settings.rotationGroupId }
            : {}),
          bodyTemplate:
            step.settings.bodyTemplate ?? step.settings.message ?? '',
          ifNotConnected: step.settings.ifNotConnected ?? 'SKIP_STEP',
        },
      };
    }

    if (step.type === 'WORKFLOW_ACTION') {
      return {
        id: step.id,
        type: 'WORKFLOW_ACTION',
        name: step.name,
        position,
        delayBefore,
        nextStepIds,
        settings: {
          actionSteps: step.settings
            .actionSteps as CampaignWorkflowActionDefinition[],
        },
      };
    }

    return {
      id: step.id,
      type: 'CONDITION',
      name: step.name,
      position,
      delayBefore,
      nextStepIds: [],
      settings: {
        branches: step.settings.branches.map((branch) => ({
          id: branch.id,
          label: branch.label,
          predicate: branch.predicate as CampaignConditionPredicate,
          nextStepIds: branch.nextStepIds ?? [],
        })),
      },
    };
  });

  return {
    schemaVersion: CAMPAIGN_SEQUENCE_SCHEMA_VERSION,
    entryStepId: input.entryStepId,
    steps,
  };
};

const toSendingSchedulePatch = (
  input: NonNullable<SaveCampaignSequenceToolInput['sendingSchedule']>,
): CampaignSendingSchedulePatch => ({
  ...(isDefined(input.timezone) ? { timezone: input.timezone } : {}),
  ...(isDefined(input.windows)
    ? {
        windows: input.windows.map((window) => ({
          daysOfWeek: window.daysOfWeek as CampaignDayOfWeek[],
          startTime: window.startTime,
          endTime: window.endTime,
        })),
      }
    : {}),
  ...(isDefined(input.pacing) ? { pacing: input.pacing } : {}),
  ...(isDefined(input.exitConditions)
    ? { exitConditions: input.exitConditions }
    : {}),
  ...(isDefined(input.openTrackingPolicy)
    ? { openTrackingPolicy: input.openTrackingPolicy }
    : {}),
});

@DefineTool({
  name: 'save_campaign_sequence',
  category: ToolCategory.ACTION,
  accessPolicy: MESSAGE_CAMPAIGN_WRITE_ACCESS_POLICY,
  description:
    'Create a new draft sequence campaign or update an existing DRAFT/PAUSED sequence campaign: ' +
    'name, audience listId, enrollmentMode, sendingSchedule, and multi-step sequenceDefinition (SEND_EMAIL, SEND_LINKEDIN_CONNECTION, SEND_LINKEDIN_DM, CONDITION). ' +
    'Automatically validates all steps, rotation groups, and {{variables}}, and syncs the backing coreWorkflow canvas so the UI shows your edits immediately. ' +
    'Never use update_record on messageCampaign.sequenceDefinition; always use this tool. Never launches or sends anything.',
})
export class SaveCampaignSequenceTool extends BaseTool<
  typeof saveCampaignSequenceInputSchema
> {
  private readonly logger = new Logger(SaveCampaignSequenceTool.name);
  readonly inputSchema = saveCampaignSequenceInputSchema;

  constructor(
    private readonly lifecycleService: CampaignSequenceLifecycleService,
  ) {
    super();
  }

  async execute({
    input,
    context: { workspaceId, authContext },
  }: ToolExecuteArgs<
    typeof saveCampaignSequenceInputSchema
  >): Promise<ToolOutput> {
    if (!isDefined(authContext)) {
      return {
        success: false,
        message: 'Failed to save campaign sequence',
        error: 'Missing workspace auth context',
      };
    }

    try {
      const sendingSchedulePatch = isDefined(input.sendingSchedule)
        ? toSendingSchedulePatch(input.sendingSchedule)
        : undefined;

      const sequenceDefinition = isDefined(input.sequenceDefinition)
        ? toCampaignSequenceDefinition(input.sequenceDefinition)
        : undefined;

      const savedCampaign =
        await this.lifecycleService.createOrUpdateSequenceCampaign({
          workspaceId,
          authContext,
          campaignId: input.campaignId,
          name: input.name,
          listId: input.listId,
          sendingSchedule: sendingSchedulePatch,
          sequenceDefinition,
        });

      if (isDefined(input.enrollmentMode)) {
        await this.lifecycleService.setEnrollmentMode({
          workspaceId,
          campaignId: savedCampaign.campaignId,
          enrollmentMode: input.enrollmentMode,
        });
      }

      const result = isDefined(input.enrollmentMode)
        ? {
            ...savedCampaign,
            launchCheck: await this.lifecycleService.getLaunchCheck({
              workspaceId,
              campaignId: savedCampaign.campaignId,
            }),
          }
        : savedCampaign;

      const issueSummary =
        result.launchCheck.issues.length > 0
          ? ` Launch issues remaining: ${result.launchCheck.issues.join('; ')}`
          : ` Ready to launch to ${result.launchCheck.recipientCount} recipient(s).`;

      return {
        success: true,
        message:
          (result.created
            ? `Draft campaign sequence "${result.name}" created with ${result.stepCount} step(s).`
            : `Campaign sequence "${result.name}" updated with ${result.stepCount} step(s).`) +
          issueSummary,
        result,
      };
    } catch (error) {
      if (error instanceof CustomException) {
        return {
          success: false,
          message: 'Failed to save campaign sequence',
          error: error.message,
        };
      }

      this.logger.error(`Failed to save campaign sequence: ${error}`);

      return {
        success: false,
        message: 'Failed to save campaign sequence',
        error:
          error instanceof Error
            ? error.message
            : 'Failed to save campaign sequence',
      };
    }
  }
}
