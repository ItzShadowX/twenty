import { WorkflowActionType } from 'twenty-shared/workflow';

import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { type LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';
import {
  WorkflowStepExecutorException,
  WorkflowStepExecutorExceptionCode,
} from 'src/modules/workflow/workflow-executor/exceptions/workflow-step-executor.exception';
import { SendLinkedInDmWorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/send-linkedin-dm.workflow-action';
import { type WorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/types/workflow-action.type';

const CHANNEL_ID = '11111111-1111-4111-8111-111111111111';
const PERSON_ID = '22222222-2222-4222-8222-222222222222';

describe('SendLinkedInDmWorkflowAction', () => {
  const startConversation = jest.fn();
  const sendToLinkedInUrl = jest.fn();
  const service = new SendLinkedInDmWorkflowAction({
    startConversation,
    sendToLinkedInUrl,
  } as unknown as LinkedInMessageSendService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const makeStep = (
    input: Record<string, string | undefined>,
  ): WorkflowAction =>
    ({
      id: 'step-1',
      name: 'Send LinkedIn DM',
      type: WorkflowActionType.SEND_LINKEDIN_DM,
      valid: true,
      settings: {
        input,
        outputSchema: {},
        errorHandlingOptions: {
          retryOnFailure: { value: 0 },
          continueOnFailure: { value: false },
        },
      },
    }) as WorkflowAction;

  it('resolves template variables and sends via startConversation when recipientPersonId is a UUID', async () => {
    startConversation.mockResolvedValue({
      messageId: 'msg-1',
      messageThreadId: 'thread-1',
    });

    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      recipientPersonId: '{{trigger.personId}}',
      recipientLinkedInUrl: '{{trigger.linkedinLink}}',
      message: 'Hey {{trigger.firstName}}, welcome!',
    });

    const output = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {
        trigger: {
          personId: PERSON_ID,
          linkedinLink: {
            primaryLinkUrl: 'https://www.linkedin.com/in/ada-lovelace',
          },
          firstName: 'Ada',
        },
      },
      runInfo: {
        workspaceId: 'ws-1',
        workflowRunId: 'run-1',
      },
    });

    expect(startConversation).toHaveBeenCalledWith({
      workspaceId: 'ws-1',
      messageChannelId: CHANNEL_ID,
      personId: PERSON_ID,
      text: 'Hey Ada, welcome!',
      fallbackLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
    });
    expect(output).toEqual({
      result: {
        success: true,
        messageChannelId: '11111111-1111-4111-8111-111111111111',
        messageId: 'msg-1',
        messageThreadId: 'thread-1',
      },
    });
  });

  it('falls back to sendToLinkedInUrl when only recipientLinkedInUrl is provided (including composite Links object)', async () => {
    sendToLinkedInUrl.mockResolvedValue({
      messageId: 'msg-2',
      messageThreadId: 'thread-2',
    });

    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      recipientLinkedInUrl: '{{trigger.linkedinLink}}',
      message: 'Hello via URL!',
    });

    const output = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {
        trigger: {
          linkedinLink: {
            primaryLinkUrl: 'https://www.linkedin.com/in/ada-lovelace',
          },
        },
      },
      runInfo: {
        workspaceId: 'ws-1',
        workflowRunId: 'run-1',
      },
    });

    expect(sendToLinkedInUrl).toHaveBeenCalledWith({
      workspaceId: 'ws-1',
      messageChannelId: CHANNEL_ID,
      linkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      text: 'Hello via URL!',
    });
    expect(output).toEqual({
      result: {
        success: true,
        messageChannelId: '11111111-1111-4111-8111-111111111111',
        messageId: 'msg-2',
        messageThreadId: 'thread-2',
      },
    });
  });

  it('throws INVALID_STEP_INPUT when neither recipientPersonId nor recipientLinkedInUrl is set', async () => {
    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      message: 'Hello!',
    });

    await expect(
      service.execute({
        currentStepId: 'step-1',
        steps: [step],
        context: {},
        runInfo: {
          workspaceId: 'ws-1',
          workflowRunId: 'run-1',
        },
      }),
    ).rejects.toMatchObject({
      code: WorkflowStepExecutorExceptionCode.INVALID_STEP_INPUT,
    });

    expect(startConversation).not.toHaveBeenCalled();
    expect(sendToLinkedInUrl).not.toHaveBeenCalled();
  });

  it('marks LinkedInChannelException as non-retriable user error and rethrows unexpected system errors', async () => {
    sendToLinkedInUrl.mockRejectedValueOnce(
      new LinkedInChannelException(
        'Daily limit reached',
        LinkedInChannelExceptionCode.RATE_LIMITED,
      ),
    );

    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      recipientLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      message: 'Hello!',
    });

    const userErrOutput = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {},
      runInfo: { workspaceId: 'ws-1', workflowRunId: 'run-1' },
    });

    expect(userErrOutput).toEqual({
      error: 'Daily limit reached',
      isUserError: true,
    });

    sendToLinkedInUrl.mockRejectedValueOnce(new Error('DB connection lost'));

    await expect(
      service.execute({
        currentStepId: 'step-1',
        steps: [step],
        context: {},
        runInfo: { workspaceId: 'ws-1', workflowRunId: 'run-1' },
      }),
    ).rejects.toThrow('DB connection lost');

    expect(WorkflowStepExecutorException).toBeDefined();
  });
});
