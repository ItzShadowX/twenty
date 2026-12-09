import { WorkflowActionType } from 'twenty-shared/workflow';

import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';
import { type LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';
import { WorkflowStepExecutorExceptionCode } from 'src/modules/workflow/workflow-executor/exceptions/workflow-step-executor.exception';
import { SendLinkedInConnectionWorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-connection/send-linkedin-connection.workflow-action';
import { type WorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/types/workflow-action.type';

const CHANNEL_ID = '11111111-1111-4111-8111-111111111111';
const PERSON_ID = '22222222-2222-4222-8222-222222222222';

describe('SendLinkedInConnectionWorkflowAction', () => {
  const sendConnectionRequest = jest.fn();
  const service = new SendLinkedInConnectionWorkflowAction({
    sendConnectionRequest,
  } as unknown as LinkedInConnectionService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const makeStep = (
    input: Record<string, string | undefined>,
  ): WorkflowAction =>
    ({
      id: 'step-1',
      name: 'Send LinkedIn Connection',
      type: WorkflowActionType.SEND_LINKEDIN_CONNECTION,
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

  it('resolves template variables and sends a LinkedIn connection request', async () => {
    sendConnectionRequest.mockResolvedValue({
      status: 'SENT',
      recipientName: 'Ada Lovelace',
      recipientLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      scheduledDelaySeconds: 0,
    });

    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      recipientPersonId: '{{trigger.personId}}',
      recipientLinkedInUrl: '{{trigger.linkedinLink}}',
      note: 'Hi {{trigger.firstName}}, would love to connect!',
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

    expect(sendConnectionRequest).toHaveBeenCalledWith({
      workspaceId: 'ws-1',
      messageChannelId: CHANNEL_ID,
      personId: PERSON_ID,
      linkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      note: 'Hi Ada, would love to connect!',
    });
    expect(output).toEqual({
      result: {
        success: true,
        messageChannelId: '11111111-1111-4111-8111-111111111111',
        status: 'SENT',
        recipientLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      },
    });
  });

  it('throws INVALID_STEP_INPUT when neither recipientPersonId nor recipientLinkedInUrl is provided', async () => {
    const step = makeStep({
      messageChannelId: CHANNEL_ID,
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
    expect(sendConnectionRequest).not.toHaveBeenCalled();
  });

  it('maps LinkedInChannelException to isUserError: true', async () => {
    sendConnectionRequest.mockRejectedValueOnce(
      new LinkedInChannelException(
        'Already connected',
        LinkedInChannelExceptionCode.INVALID_INPUT,
      ),
    );

    const step = makeStep({
      messageChannelId: CHANNEL_ID,
      recipientLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
    });

    const output = await service.execute({
      currentStepId: 'step-1',
      steps: [step],
      context: {},
      runInfo: { workspaceId: 'ws-1', workflowRunId: 'run-1' },
    });

    expect(output).toEqual({
      error: 'Already connected',
      isUserError: true,
    });
  });
});
