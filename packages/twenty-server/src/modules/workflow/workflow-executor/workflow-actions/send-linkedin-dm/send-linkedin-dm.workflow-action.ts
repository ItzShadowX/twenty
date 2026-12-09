import { Injectable, Optional } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { CommunicationChannelKind } from 'twenty-shared/types';
import { isPlainObject, isValidUuid, resolveInput } from 'twenty-shared/utils';

import { CommunicationRotationService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation.service';
import { type WorkflowAction } from 'src/modules/workflow/workflow-executor/interfaces/workflow-action.interface';

import { LinkedInChannelException } from 'src/modules/messaging/linkedin/linkedin.exception';
import { LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';
import {
  WorkflowStepExecutorException,
  WorkflowStepExecutorExceptionCode,
} from 'src/modules/workflow/workflow-executor/exceptions/workflow-step-executor.exception';
import { type WorkflowActionInput } from 'src/modules/workflow/workflow-executor/types/workflow-action-input.type';
import { type WorkflowActionOutput } from 'src/modules/workflow/workflow-executor/types/workflow-action-output.type';
import { findStepOrThrow } from 'src/modules/workflow/workflow-executor/utils/find-step-or-throw.util';
import { isWorkflowSendLinkedInDmAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/guards/is-workflow-send-linkedin-dm-action.guard';

const coerceTrimmedString = (value: unknown): string => {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }

  return '';
};

const coerceLinkedInUrl = (value: unknown): string => {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (isPlainObject(value) && typeof value.primaryLinkUrl === 'string') {
    return value.primaryLinkUrl.trim();
  }

  return '';
};

@Injectable()
export class SendLinkedInDmWorkflowAction implements WorkflowAction {
  constructor(
    private readonly linkedInMessageSendService: LinkedInMessageSendService,
    @Optional()
    private readonly communicationRotationService?: CommunicationRotationService,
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

    const resolvedInput = resolveInput(step.settings.input, context);
    const inputRecord = isPlainObject(resolvedInput) ? resolvedInput : {};

    let messageChannelId = coerceTrimmedString(inputRecord.messageChannelId);
    const rotationGroupId = coerceTrimmedString(inputRecord.rotationGroupId);
    const recipientPersonId = coerceTrimmedString(
      inputRecord.recipientPersonId,
    );
    const recipientLinkedInUrl = coerceLinkedInUrl(
      inputRecord.recipientLinkedInUrl,
    );
    const message = coerceTrimmedString(inputRecord.message);

    if (!isValidUuid(messageChannelId) && isValidUuid(rotationGroupId)) {
      if (!this.communicationRotationService) {
        throw new WorkflowStepExecutorException(
          'Communication rotation service is not available',
          WorkflowStepExecutorExceptionCode.INVALID_STEP_INPUT,
        );
      }

      const selection = await this.communicationRotationService.selectSender({
        workspaceId: runInfo.workspaceId,
        rotationGroupId,
        expectedChannelKind: CommunicationChannelKind.LINKEDIN,
        actionKind: 'LINKEDIN_DM',
      });

      if (selection.status === 'DEFER') {
        return {
          error: `No LinkedIn accounts in this rotation group are currently available (${selection.reason}); next retry at ${selection.retryAt.toISOString()}`,
          isUserError: true,
        };
      }

      if (selection.status !== 'SELECTED') {
        return {
          error: selection.reason,
          isUserError: true,
        };
      }

      messageChannelId = selection.sender.messageChannelId;
    }

    if (!isValidUuid(messageChannelId)) {
      throw new WorkflowStepExecutorException(
        'A connected LinkedIn account or rotation group must be selected',
        WorkflowStepExecutorExceptionCode.INVALID_STEP_INPUT,
      );
    }

    if (!isNonEmptyString(message)) {
      throw new WorkflowStepExecutorException(
        'Message text is required',
        WorkflowStepExecutorExceptionCode.INVALID_STEP_INPUT,
      );
    }

    if (
      !isValidUuid(recipientPersonId) &&
      !isNonEmptyString(recipientLinkedInUrl)
    ) {
      throw new WorkflowStepExecutorException(
        'Either a valid Recipient Person ID or a Recipient LinkedIn URL is required',
        WorkflowStepExecutorExceptionCode.INVALID_STEP_INPUT,
      );
    }

    try {
      const sent = isValidUuid(recipientPersonId)
        ? await this.linkedInMessageSendService.startConversation({
            workspaceId: runInfo.workspaceId,
            messageChannelId,
            personId: recipientPersonId,
            text: message,
            ...(isNonEmptyString(recipientLinkedInUrl)
              ? { fallbackLinkedInUrl: recipientLinkedInUrl }
              : {}),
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
          messageChannelId,
          messageId: sent.messageId,
          messageThreadId: sent.messageThreadId,
        },
      };
    } catch (error) {
      if (error instanceof LinkedInChannelException) {
        return {
          error: error.message,
          isUserError: true,
        };
      }

      throw error;
    }
  }
}
