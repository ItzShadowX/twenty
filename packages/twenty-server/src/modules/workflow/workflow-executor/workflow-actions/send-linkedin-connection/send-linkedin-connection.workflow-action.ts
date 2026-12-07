import { Injectable } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isValidUuid, resolveInput } from 'twenty-shared/utils';

import { type WorkflowAction } from 'src/modules/workflow/workflow-executor/interfaces/workflow-action.interface';

import { LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';
import {
  WorkflowStepExecutorException,
  WorkflowStepExecutorExceptionCode,
} from 'src/modules/workflow/workflow-executor/exceptions/workflow-step-executor.exception';
import { type WorkflowActionInput } from 'src/modules/workflow/workflow-executor/types/workflow-action-input.type';
import { type WorkflowActionOutput } from 'src/modules/workflow/workflow-executor/types/workflow-action-output.type';
import { findStepOrThrow } from 'src/modules/workflow/workflow-executor/utils/find-step-or-throw.util';
import { isWorkflowSendLinkedInConnectionAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-connection/guards/is-workflow-send-linkedin-connection-action.guard';
import { type WorkflowSendLinkedInConnectionActionInput } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-connection/types/workflow-send-linkedin-connection-action-input.type';

@Injectable()
export class SendLinkedInConnectionWorkflowAction implements WorkflowAction {
  constructor(
    private readonly linkedInConnectionService: LinkedInConnectionService,
  ) {}

  async execute({
    currentStepId,
    steps,
    context,
    runInfo,
  }: WorkflowActionInput): Promise<WorkflowActionOutput> {
    const step = findStepOrThrow({ stepId: currentStepId, steps });

    if (!isWorkflowSendLinkedInConnectionAction(step)) {
      throw new WorkflowStepExecutorException(
        'Step is not a send LinkedIn connection action',
        WorkflowStepExecutorExceptionCode.INVALID_STEP_TYPE,
      );
    }

    const resolvedInput = resolveInput(
      step.settings.input,
      context,
    ) as WorkflowSendLinkedInConnectionActionInput;

    const messageChannelId = resolvedInput.messageChannelId?.trim() ?? '';
    const recipientPersonId = resolvedInput.recipientPersonId?.trim() ?? '';
    const recipientLinkedInUrl =
      resolvedInput.recipientLinkedInUrl?.trim() ?? '';
    const note = resolvedInput.note?.trim() ?? '';

    if (!isValidUuid(messageChannelId)) {
      return {
        error: 'A connected LinkedIn account must be selected',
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
      const result = await this.linkedInConnectionService.sendConnectionRequest(
        {
          workspaceId: runInfo.workspaceId,
          messageChannelId,
          ...(isValidUuid(recipientPersonId)
            ? { personId: recipientPersonId }
            : {}),
          ...(isNonEmptyString(recipientLinkedInUrl)
            ? { linkedInUrl: recipientLinkedInUrl }
            : {}),
          ...(isNonEmptyString(note) ? { note } : {}),
        },
      );

      return {
        result: {
          success: true,
          status: result.status,
          recipientLinkedInUrl: result.recipientLinkedInUrl,
        },
      };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : 'Failed to send LinkedIn connection request',
      };
    }
  }
}
