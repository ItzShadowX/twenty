import { Injectable } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isValidUuid, resolveInput } from 'twenty-shared/utils';

import { type WorkflowAction } from 'src/modules/workflow/workflow-executor/interfaces/workflow-action.interface';

import { LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';
import {
  WorkflowStepExecutorException,
  WorkflowStepExecutorExceptionCode,
} from 'src/modules/workflow/workflow-executor/exceptions/workflow-step-executor.exception';
import { type WorkflowActionInput } from 'src/modules/workflow/workflow-executor/types/workflow-action-input.type';
import { type WorkflowActionOutput } from 'src/modules/workflow/workflow-executor/types/workflow-action-output.type';
import { findStepOrThrow } from 'src/modules/workflow/workflow-executor/utils/find-step-or-throw.util';
import { isWorkflowSendLinkedInDmAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/guards/is-workflow-send-linkedin-dm-action.guard';
import { type WorkflowSendLinkedInDmActionInput } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/types/workflow-send-linkedin-dm-action-input.type';

@Injectable()
export class SendLinkedInDmWorkflowAction implements WorkflowAction {
  constructor(
    private readonly linkedInMessageSendService: LinkedInMessageSendService,
  ) {}

  async execute({
    currentStepId,
    steps,
    context,
    runInfo,
  }: WorkflowActionInput): Promise<WorkflowActionOutput> {
    const step = findStepOrThrow({ stepId: currentStepId, steps });

    if (!isWorkflowSendLinkedInDmAction(step)) {
      throw new WorkflowStepExecutorException(
        'Step is not a send LinkedIn DM action',
        WorkflowStepExecutorExceptionCode.INVALID_STEP_TYPE,
      );
    }

    const resolvedInput = resolveInput(
      step.settings.input,
      context,
    ) as WorkflowSendLinkedInDmActionInput;

    const messageChannelId = resolvedInput.messageChannelId?.trim() ?? '';
    const recipientPersonId = resolvedInput.recipientPersonId?.trim() ?? '';
    const recipientLinkedInUrl =
      resolvedInput.recipientLinkedInUrl?.trim() ?? '';
    const message = resolvedInput.message?.trim() ?? '';

    if (!isValidUuid(messageChannelId)) {
      return {
        error: 'A connected LinkedIn account must be selected',
      };
    }

    if (!isNonEmptyString(message)) {
      return {
        error: 'Message text is required',
      };
    }

    if (
      !isValidUuid(recipientPersonId) &&
      !isNonEmptyString(recipientLinkedInUrl)
    ) {
      return {
        error:
          'Either a valid Recipient Person ID or a Recipient LinkedIn URL is required',
      };
    }

    try {
      const sent = isValidUuid(recipientPersonId)
        ? await this.linkedInMessageSendService.startConversation({
            workspaceId: runInfo.workspaceId,
            messageChannelId,
            personId: recipientPersonId,
            text: message,
          })
        : await this.linkedInMessageSendService.sendToLinkedInUrl({
            workspaceId: runInfo.workspaceId,
            messageChannelId,
            linkedInUrl: recipientLinkedInUrl,
            text: message,
          });

      return {
        result: {
          success: true,
          messageId: sent.messageId,
          messageThreadId: sent.messageThreadId,
        },
      };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to send LinkedIn DM',
      };
    }
  }
}
