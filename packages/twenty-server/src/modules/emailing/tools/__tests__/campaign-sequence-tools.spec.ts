import { Test, type TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import {
  CommunicationChannelKind,
  ConnectedAccountProvider,
  MessageCampaignStatus,
  MessageChannelType,
} from 'twenty-shared/types';

import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import {
  EmailingDomainException,
  EmailingDomainExceptionCode,
} from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';
import { toToolJsonSchema } from 'src/engine/core-modules/record-crud/utils/to-tool-json-schema.util';
import { CommunicationRotationGroupMetadataService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-metadata.service';
import { ConnectedAccountMetadataService } from 'src/engine/metadata-modules/connected-account/connected-account-metadata.service';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignSequenceLifecycleService } from 'src/modules/emailing/sequence/services/campaign-sequence-lifecycle.service';
import { CampaignSequenceReportService } from 'src/modules/emailing/sequence/services/campaign-sequence-report.service';
import { CampaignVariableService } from 'src/modules/emailing/services/campaign-variable.service';
import { UnsubscribeTopicService } from 'src/modules/emailing/services/unsubscribe-topic.service';
import { CheckCampaignLaunchTool } from 'src/modules/emailing/tools/check-campaign-launch.tool';
import { GetCampaignOverviewTool } from 'src/modules/emailing/tools/get-campaign-overview.tool';
import { GetCampaignSequenceTool } from 'src/modules/emailing/tools/get-campaign-sequence.tool';
import { LaunchCampaignSequenceTool } from 'src/modules/emailing/tools/launch-campaign-sequence.tool';
import { ListCampaignSendingOptionsTool } from 'src/modules/emailing/tools/list-campaign-sending-options.tool';
import { ManageCampaignSequenceStatusTool } from 'src/modules/emailing/tools/manage-campaign-sequence-status.tool';
import { SaveCampaignSequenceTool } from 'src/modules/emailing/tools/save-campaign-sequence.tool';

describe('Campaign sequence AI tools', () => {
  const workspaceId = 'workspace-1';
  const userWorkspaceId = 'user-workspace-1';
  const campaignId = '20202020-0000-4000-8000-000000000001';
  const listId = '20202020-0000-4000-8000-000000000002';
  const emailRotationGroupId = '20202020-0000-4000-8000-000000000003';
  const linkedInRotationGroupId = '20202020-0000-4000-8000-000000000004';

  const authContext = {
    type: 'user',
    workspace: { id: workspaceId },
    userWorkspaceId,
  } as WorkspaceAuthContext;

  const toolContext = {
    workspaceId,
    userWorkspaceId,
    authContext,
  };

  let saveTool: SaveCampaignSequenceTool;
  let getTool: GetCampaignSequenceTool;
  let listOptionsTool: ListCampaignSendingOptionsTool;
  let checkLaunchTool: CheckCampaignLaunchTool;
  let launchTool: LaunchCampaignSequenceTool;
  let manageStatusTool: ManageCampaignSequenceStatusTool;
  let overviewTool: GetCampaignOverviewTool;

  let lifecycleService: {
    createOrUpdateSequenceCampaign: jest.Mock;
    getSequenceCampaignDetails: jest.Mock;
    getLaunchCheck: jest.Mock;
    launchSequence: jest.Mock;
    pauseSequence: jest.Mock;
    resumeSequence: jest.Mock;
    cancelSequence: jest.Mock;
  };
  let reportService: {
    getOverview: jest.Mock;
    getActivity: jest.Mock;
  };

  beforeEach(async () => {
    lifecycleService = {
      createOrUpdateSequenceCampaign: jest.fn(),
      getSequenceCampaignDetails: jest.fn(),
      getLaunchCheck: jest.fn(),
      launchSequence: jest.fn(),
      pauseSequence: jest.fn(),
      resumeSequence: jest.fn(),
      cancelSequence: jest.fn(),
    };
    reportService = {
      getOverview: jest.fn(),
      getActivity: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SaveCampaignSequenceTool,
        GetCampaignSequenceTool,
        ListCampaignSendingOptionsTool,
        CheckCampaignLaunchTool,
        LaunchCampaignSequenceTool,
        ManageCampaignSequenceStatusTool,
        GetCampaignOverviewTool,
        {
          provide: CampaignSequenceLifecycleService,
          useValue: lifecycleService,
        },
        {
          provide: CampaignSequenceReportService,
          useValue: reportService,
        },
        {
          provide: getRepositoryToken(MessageChannelEntity),
          useValue: {
            find: jest.fn().mockResolvedValue([
              {
                id: 'ch-email-1',
                connectedAccountId: 'acc-email-1',
                type: MessageChannelType.EMAIL_GROUP,
                handle: 'sales@example.com',
                displayName: 'Sales',
                isSyncEnabled: true,
                connectedAccount: {
                  handle: 'sales@example.com',
                  name: 'Sales',
                  provider: ConnectedAccountProvider.EMAIL_GROUP,
                  connectionParameters: { SMTP: { host: 'smtp.example.com' } },
                },
              },
              {
                id: 'ch-li-1',
                connectedAccountId: 'acc-li-1',
                type: MessageChannelType.APP,
                handle: 'https://www.linkedin.com/in/alice',
                displayName: 'Alice',
                isSyncEnabled: true,
                connectedAccount: {
                  handle: 'https://www.linkedin.com/in/alice',
                  name: 'Alice',
                  provider: ConnectedAccountProvider.LINKEDIN,
                },
              },
            ]),
          },
        },
        {
          provide: ConnectedAccountMetadataService,
          useValue: {
            findMailboxesUsableByCaller: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: UnsubscribeTopicService,
          useValue: {
            getUnsubscribeTopics: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: CampaignVariableService,
          useValue: {
            getPersonCampaignVariables: jest.fn().mockResolvedValue({
              definitions: [
                { name: 'name.firstName', label: 'First Name' },
                { name: 'jobTitle', label: 'Job Title' },
              ],
              knownVariableNames: new Set(['name.firstName', 'jobTitle']),
            }),
          },
        },
        {
          provide: CommunicationRotationGroupMetadataService,
          useValue: {
            listGroups: jest.fn().mockResolvedValue([
              {
                id: emailRotationGroupId,
                name: 'Test',
                channelKind: CommunicationChannelKind.EMAIL,
                strategy: 'ROUND_ROBIN',
                isActive: true,
                members: [
                  {
                    messageChannelId: 'ch-email-1',
                    handle: 'sales@example.com',
                    displayName: 'Sales',
                    isEnabled: true,
                    isHealthy: true,
                    healthReason: null,
                  },
                ],
              },
              {
                id: linkedInRotationGroupId,
                name: 'Test',
                channelKind: CommunicationChannelKind.LINKEDIN,
                strategy: 'ROUND_ROBIN',
                isActive: true,
                members: [
                  {
                    messageChannelId: 'ch-li-1',
                    handle: 'https://www.linkedin.com/in/alice',
                    displayName: 'Alice',
                    isEnabled: true,
                    isHealthy: true,
                    healthReason: null,
                  },
                ],
              },
            ]),
          },
        },
        {
          provide: WorkspaceOrmManager,
          useValue: {
            executeInWorkspaceContext: jest.fn((callback) => callback()),
            getRepository: jest.fn().mockResolvedValue({
              find: jest.fn().mockResolvedValue([{ id: listId, name: 'Test' }]),
            }),
            getRepositoryWithoutPermissionChecks: jest.fn().mockReturnValue({
              find: jest.fn().mockResolvedValue([{ id: listId, name: 'Test' }]),
              createQueryBuilder: jest.fn().mockReturnValue({
                select: jest.fn().mockReturnThis(),
                addSelect: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                groupBy: jest.fn().mockReturnThis(),
                getRawMany: jest
                  .fn()
                  .mockResolvedValue([{ listId, count: '42' }]),
              }),
            }),
          },
        },
      ],
    }).compile();

    saveTool = module.get(SaveCampaignSequenceTool);
    getTool = module.get(GetCampaignSequenceTool);
    listOptionsTool = module.get(ListCampaignSendingOptionsTool);
    checkLaunchTool = module.get(CheckCampaignLaunchTool);
    launchTool = module.get(LaunchCampaignSequenceTool);
    manageStatusTool = module.get(ManageCampaignSequenceStatusTool);
    overviewTool = module.get(GetCampaignOverviewTool);
  });

  it('converts every tool inputSchema cleanly to JSON schema for the LLM', () => {
    const tools = [
      saveTool,
      getTool,
      listOptionsTool,
      checkLaunchTool,
      launchTool,
      manageStatusTool,
      overviewTool,
    ];

    for (const tool of tools) {
      const jsonSchema = toToolJsonSchema(tool.inputSchema);

      expect(jsonSchema).toBeDefined();
    }
  });

  it('lists EMAIL and LINKEDIN rotation groups, channels, lists, and variables', async () => {
    const output = await listOptionsTool.execute({
      input: {},
      context: toolContext,
    });

    expect(output.success).toBe(true);
    expect(output.result).toMatchObject({
      rotationGroups: [
        { id: emailRotationGroupId, name: 'Test', channelKind: 'EMAIL' },
        { id: linkedInRotationGroupId, name: 'Test', channelKind: 'LINKEDIN' },
      ],
      emailGroupChannels: [
        { fromAddress: 'sales@example.com', smtpConfigured: true },
      ],
      linkedInChannels: [
        {
          messageChannelId: 'ch-li-1',
          handle: 'https://www.linkedin.com/in/alice',
        },
      ],
      audienceLists: [{ id: listId, name: 'Test', memberCount: 42 }],
    });
  });

  it('creates a multi-step email + LinkedIn sequence and infers ROTATION_GROUP senderType', async () => {
    lifecycleService.createOrUpdateSequenceCampaign.mockResolvedValue({
      campaignId,
      name: 'WordPress Audit Outreach',
      status: MessageCampaignStatus.DRAFT,
      mode: 'SEQUENCE',
      listId,
      coreWorkflowId: 'wf-1',
      coreWorkflowVersionId: 'wfv-1',
      created: true,
      stepCount: 2,
      variablesUsed: ['name.firstName'],
      sendingSchedule: {},
      sequenceDefinition: {
        schemaVersion: 1,
        entryStepId: 'step-1',
        steps: [],
      },
      launchCheck: { recipientCount: 42, stepCount: 2, issues: [] },
    });

    const output = await saveTool.execute({
      input: {
        name: 'WordPress Audit Outreach',
        listId,
        sequenceDefinition: {
          entryStepId: 'step-1',
          steps: [
            {
              id: 'step-1',
              type: 'SEND_EMAIL',
              name: 'Initial Email',
              delayBefore: { mode: 'IMMEDIATE' },
              nextStepIds: ['step-2'],
              settings: {
                rotationGroupId: emailRotationGroupId,
                subject:
                  'Quick question, {{name.firstName | default: "there"}}',
                body: 'Hi {{name.firstName}},\n\nLet us chat.',
              },
            },
            {
              id: 'step-2',
              type: 'SEND_LINKEDIN_CONNECTION',
              name: 'Connect on LinkedIn',
              delayBefore: {
                mode: 'DURATION',
                days: 3,
                hours: 0,
                minutes: 0,
                countBusinessDaysOnly: false,
              },
              nextStepIds: [],
              settings: {
                rotationGroupId: linkedInRotationGroupId,
                noteTemplate: 'Hi {{name.firstName}}, following up here.',
              },
            },
          ],
        },
      },
      context: toolContext,
    });

    expect(output.success).toBe(true);
    expect(output.message).toContain('created with 2 step(s)');

    const callArg =
      lifecycleService.createOrUpdateSequenceCampaign.mock.calls[0][0];

    expect(callArg.sequenceDefinition.steps[0].settings.senderType).toBe(
      'ROTATION_GROUP',
    );
    expect(callArg.sequenceDefinition.steps[0].settings.rotationGroupId).toBe(
      emailRotationGroupId,
    );
    expect(
      JSON.parse(callArg.sequenceDefinition.steps[0].settings.bodyTemplate)
        .type,
    ).toBe('doc');
  });

  it('refuses to launch when recipient count changed since launch check', async () => {
    lifecycleService.getLaunchCheck.mockResolvedValue({
      recipientCount: 50,
      stepCount: 2,
      issues: [],
    });

    const output = await launchTool.execute({
      input: {
        campaignId,
        expectedRecipientCount: 42,
      },
      context: toolContext,
    });

    expect(output.success).toBe(false);
    expect(output.error).toContain('Expected 42');
    expect(lifecycleService.launchSequence).not.toHaveBeenCalled();
  });

  it('surfaces domain errors cleanly on save_campaign_sequence', async () => {
    lifecycleService.createOrUpdateSequenceCampaign.mockRejectedValue(
      new EmailingDomainException(
        'Unknown campaign variables: company.name',
        EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
      ),
    );

    const output = await saveTool.execute({
      input: { name: 'Bad vars' },
      context: toolContext,
    });

    expect(output).toEqual({
      success: false,
      message: 'Failed to save campaign sequence',
      error: 'Unknown campaign variables: company.name',
    });
  });

  it('transitions campaign status via manage_campaign_sequence_status', async () => {
    lifecycleService.pauseSequence.mockResolvedValue({
      campaignId,
      status: MessageCampaignStatus.PAUSED,
    });

    const output = await manageStatusTool.execute({
      input: { campaignId, action: 'PAUSE' },
      context: toolContext,
    });

    expect(output.success).toBe(true);
    expect(lifecycleService.pauseSequence).toHaveBeenCalledWith({
      workspaceId,
      campaignId,
    });
  });

  it('passes partial sendingSchedule directly without redundant getSequenceCampaignDetails and supports reply-thread omitted subject and WORKFLOW_ACTION steps', async () => {
    lifecycleService.createOrUpdateSequenceCampaign.mockResolvedValue({
      campaignId,
      name: 'Edited Campaign',
      status: MessageCampaignStatus.DRAFT,
      mode: 'SEQUENCE',
      listId,
      coreWorkflowId: 'wf-1',
      coreWorkflowVersionId: 'wfv-1',
      created: false,
      stepCount: 2,
      variablesUsed: [],
      sendingSchedule: {},
      sequenceDefinition: {
        schemaVersion: 1,
        entryStepId: 'step-1',
        steps: [],
      },
      launchCheck: { recipientCount: 42, stepCount: 2, issues: [] },
    });

    const parsed = saveTool.inputSchema.safeParse({
      campaignId,
      sendingSchedule: { timezone: 'America/New_York' },
      sequenceDefinition: {
        entryStepId: 'step-1',
        steps: [
          {
            id: 'step-1',
            type: 'SEND_EMAIL',
            name: 'Follow-up Reply',
            nextStepIds: ['step-2'],
            settings: {
              rotationGroupId: emailRotationGroupId,
              replyToPreviousStepId: 'step-0',
              body: 'Just bumping this up.',
            },
          },
          {
            id: 'step-2',
            type: 'WORKFLOW_ACTION',
            name: 'Update Person',
            nextStepIds: [],
            settings: {
              actionSteps: [
                {
                  id: '44444444-4444-4444-8444-444444444444',
                  name: 'Update Person',
                  type: 'UPDATE_RECORD',
                },
              ],
            },
          },
        ],
      },
    });

    expect(parsed.success).toBe(true);

    if (!parsed.success) {
      return;
    }

    const output = await saveTool.execute({
      input: parsed.data,
      context: toolContext,
    });

    expect(output.success).toBe(true);
    expect(lifecycleService.getSequenceCampaignDetails).not.toHaveBeenCalled();

    const callArg =
      lifecycleService.createOrUpdateSequenceCampaign.mock.calls[0][0];

    expect(callArg.sendingSchedule).toEqual({ timezone: 'America/New_York' });
    expect(callArg.sequenceDefinition.steps[0].settings.subject).toBe('');
    expect(callArg.sequenceDefinition.steps[1].type).toBe('WORKFLOW_ACTION');
  });

  it('rejects whitespace-only campaign names in save_campaign_sequence schema', () => {
    const parsed = saveTool.inputSchema.safeParse({ name: '   ' });

    expect(parsed.success).toBe(false);
  });

  it('returns structured failure output when read tools hit EmailingDomainException', async () => {
    const notFoundError = new EmailingDomainException(
      `Campaign ${campaignId} not found`,
      EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_FOUND,
    );

    lifecycleService.getSequenceCampaignDetails.mockRejectedValue(
      notFoundError,
    );
    lifecycleService.getLaunchCheck.mockRejectedValue(notFoundError);
    reportService.getOverview.mockRejectedValue(notFoundError);

    const getResult = await getTool.execute({
      input: { campaignId },
      context: toolContext,
    });
    const checkResult = await checkLaunchTool.execute({
      input: { campaignId },
      context: toolContext,
    });
    const overviewResult = await overviewTool.execute({
      input: { campaignId, includeRecentActivity: false },
      context: toolContext,
    });

    expect(getResult).toEqual({
      success: false,
      message: 'Failed to get campaign sequence',
      error: `Campaign ${campaignId} not found`,
    });
    expect(checkResult).toEqual({
      success: false,
      message: 'Failed to check campaign launch readiness',
      error: `Campaign ${campaignId} not found`,
    });
    expect(overviewResult).toEqual({
      success: false,
      message: 'Failed to get campaign overview',
      error: `Campaign ${campaignId} not found`,
    });
  });
});
