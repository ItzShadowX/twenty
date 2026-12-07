import { WorkflowActionType } from 'twenty-shared/workflow';

import { type LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';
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
      message: 'Hey {{trigger.firstName}}, welcome!',
    });

    const output = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {
        trigger: {
          personId: PERSON_ID,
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
    });
    expect(output).toEqual({
      result: {
        success: true,
        messageId: 'msg-1',
        messageThreadId: 'thread-1',
      },
    });
  });

  it('falls back to sendToLinkedInUrl when only recipientLinkedInUrl is provided', async () => {
    sendToLinkedInUrl.mockResolvedValue({
      messageId: 'msg-2',
      messageThreadId: 'thread-2',
    });

    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      recipientLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      message: 'Hello via URL!',
    });

    const output = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {},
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
        messageId: 'msg-2',
        messageThreadId: 'thread-2',
      },
    });
  });

  it('returns an error when neither recipientPersonId nor recipientLinkedInUrl is set', async () => {
    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      message: 'Hello!',
    });

    const output = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {},
      runInfo: {
        workspaceId: 'ws-1',
        workflowRunId: 'run-1',
      },
    });

    expect(output.error).toContain('Recipient');
    expect(startConversation).not.toHaveBeenCalled();
    expect(sendToLinkedInUrl).not.toHaveBeenCalled();
  });
});
