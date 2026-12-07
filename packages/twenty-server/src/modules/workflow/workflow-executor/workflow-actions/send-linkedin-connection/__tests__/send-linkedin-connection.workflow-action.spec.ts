import { WorkflowActionType } from 'twenty-shared/workflow';

import { type LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';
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
      note: 'Hi {{trigger.firstName}}, would love to connect!',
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

    expect(sendConnectionRequest).toHaveBeenCalledWith({
      workspaceId: 'ws-1',
      messageChannelId: CHANNEL_ID,
      personId: PERSON_ID,
      note: 'Hi Ada, would love to connect!',
    });
    expect(output).toEqual({
      result: {
        success: true,
        status: 'SENT',
        recipientLinkedInUrl: 'https://www.linkedin.com/in/ada-lovelace',
      },
    });
  });

  it('returns an error when neither recipientPersonId nor recipientLinkedInUrl is provided', async () => {
    const step = makeStep({
      messageChannelId: CHANNEL_ID,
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
    expect(sendConnectionRequest).not.toHaveBeenCalled();
  });
});
