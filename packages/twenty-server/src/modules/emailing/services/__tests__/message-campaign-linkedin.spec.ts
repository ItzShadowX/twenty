import {
  encodeLinkedInCampaignFromAddress,
  extractLinkedInChannelIdFromCampaignFromAddress,
  isLinkedInCampaignFromAddress,
} from 'twenty-shared/utils';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { CAMPAIGN_FAILURE_REASON } from 'src/engine/core-modules/emailing-domain/constants/campaign-failure-reason.constant';
import { MessageCampaignBatchDeliveryService } from 'src/modules/emailing/services/message-campaign-batch-delivery.service';
import {
  LinkedInChannelException,
  LinkedInChannelExceptionCode,
} from 'src/modules/messaging/linkedin/linkedin.exception';

describe('LinkedIn Campaigns', () => {
  const channelId = '56f1f938-a46c-4bf0-adf7-0a81719bb80a';

  it('encodes and extracts LinkedIn channel IDs from campaign fromAddress', () => {
    const encoded = encodeLinkedInCampaignFromAddress(channelId);

    expect(encoded).toBe(`linkedin+${channelId}@twenty.linkedin`);
    expect(isLinkedInCampaignFromAddress(encoded)).toBe(true);
    expect(extractLinkedInChannelIdFromCampaignFromAddress(encoded)).toBe(
      channelId,
    );
    expect(isLinkedInCampaignFromAddress('sales@company.com')).toBe(false);
    expect(
      extractLinkedInChannelIdFromCampaignFromAddress('sales@company.com'),
    ).toBeNull();
    expect(
      extractLinkedInChannelIdFromCampaignFromAddress(
        'linkedin+not-a-uuid@twenty.linkedin',
      ),
    ).toBeNull();
    expect(
      isLinkedInCampaignFromAddress('linkedin+not-a-uuid@twenty.linkedin'),
    ).toBe(false);
  });

  it('renders per-person variables and dispatches LinkedIn campaign batches via LinkedInMessageSendService', async () => {
    const executeRaw = jest
      .fn()
      .mockResolvedValue([{ id: 'del-1' }, { id: 'del-2' }]);
    const updateDelivery = jest.fn().mockResolvedValue({
      generatedMaps: [{ id: 'del-1' }, { id: 'del-2' }],
    });
    const findPeople = jest.fn().mockResolvedValue([
      { id: 'person-1', name: { firstName: 'Ada', lastName: 'Lovelace' } },
      { id: 'person-2', name: { firstName: 'Grace', lastName: 'Hopper' } },
    ]);

    const workspaceOrmManager = {
      executeInWorkspaceContext: jest.fn((fn: () => Promise<unknown>) => fn()),
      getRepositoryWithoutPermissionChecks: jest.fn(
        (entity: { name?: string }) => {
          if (entity?.name === 'PersonWorkspaceEntity') {
            return { find: findPeople };
          }

          return {
            update: updateDelivery,
            executeRaw,
          };
        },
      ),
    };

    const startConversation = jest
      .fn()
      .mockResolvedValueOnce({ messageId: 'li-msg-1', messageThreadId: 'th-1' })
      .mockRejectedValueOnce(
        new LinkedInChannelException(
          'Daily limit reached',
          LinkedInChannelExceptionCode.RATE_LIMITED,
        ),
      );

    const campaignVariableService = {
      buildVariablesForPerson: jest.fn(
        async (
          _ws: string,
          person: { name?: { firstName?: string } } | null,
        ) => ({
          'name.firstName': person?.name?.firstName ?? '',
        }),
      ),
    };

    const service = new MessageCampaignBatchDeliveryService(
      {} as never,
      workspaceOrmManager as never,
      {} as never,
      {} as never,
      campaignVariableService as never,
      {} as never,
      {} as never,
      {
        findRunningCampaign: jest.fn().mockResolvedValue({
          id: 'camp-1',
          fromAddress: {
            primaryEmail: encodeLinkedInCampaignFromAddress(channelId),
          },
          bodyTemplate: 'Hey {{name.firstName}}, quick LinkedIn note!',
        }),
        finalizeCampaignIfComplete: jest.fn().mockResolvedValue(undefined),
      } as never,
      {
        scheduleRefresh: jest.fn().mockResolvedValue(undefined),
      } as never,
      {} as never,
      { startConversation } as never,
    );

    const workspaceId = '20202020-1c25-4d02-bf25-6aeccf7ea419';

    await service.processSendBatchJob({
      workspaceId,
      campaignId: 'camp-1',
      messageChannelId: channelId,
      userWorkspaceId: 'uw-1',
      recipients: [
        {
          messageId: 'del-1',
          personId: 'person-1',
          email: 'https://www.linkedin.com/in/ada',
        },
        {
          messageId: 'del-2',
          personId: 'person-2',
          email: 'https://www.linkedin.com/in/grace',
        },
      ],
    });

    expect(startConversation).toHaveBeenNthCalledWith(1, {
      workspaceId,
      messageChannelId: channelId,
      personId: 'person-1',
      text: 'Hey Ada, quick LinkedIn note!',
      allowQueueing: false,
    });
    expect(startConversation).toHaveBeenNthCalledWith(2, {
      workspaceId,
      messageChannelId: channelId,
      personId: 'person-2',
      text: 'Hey Grace, quick LinkedIn note!',
      allowQueueing: false,
    });
    expect(executeRaw).toHaveBeenCalledTimes(2);
    const [, firstParams] = executeRaw.mock.calls[0] as [
      string,
      {
        states: string[];
        failureReasons: Array<string | null>;
        providerMessageIds: Array<string | null>;
      },
    ];
    const [, secondParams] = executeRaw.mock.calls[1] as [
      string,
      {
        states: string[];
        failureReasons: Array<string | null>;
        providerMessageIds: Array<string | null>;
      },
    ];

    expect(firstParams.states).toEqual([CAMPAIGN_DELIVERY_STATE.SENT]);
    expect(firstParams.failureReasons).toEqual([null]);
    expect(firstParams.providerMessageIds).toEqual(['li-msg-1']);
    expect(secondParams.states).toEqual([CAMPAIGN_DELIVERY_STATE.FAILED]);
    expect(secondParams.failureReasons).toEqual([
      CAMPAIGN_FAILURE_REASON.RATE_LIMITED,
    ]);
    expect(secondParams.providerMessageIds).toEqual([null]);
  });

  it('defers cooldown-rate-limited LinkedIn campaign recipients instead of failing them permanently', async () => {
    const executeRaw = jest.fn().mockResolvedValue([{ id: 'del-1' }]);
    const updateDelivery = jest.fn().mockResolvedValue({
      generatedMaps: [{ id: 'del-1' }],
    });
    const findPeople = jest
      .fn()
      .mockResolvedValue([
        { id: 'person-1', name: { firstName: 'Ada', lastName: 'Lovelace' } },
      ]);
    const queueAdd = jest.fn().mockResolvedValue(undefined);

    const workspaceOrmManager = {
      executeInWorkspaceContext: jest.fn((fn: () => Promise<unknown>) => fn()),
      getRepositoryWithoutPermissionChecks: jest.fn(
        (entity: { name?: string }) =>
          entity?.name === 'PersonWorkspaceEntity'
            ? { find: findPeople }
            : { update: updateDelivery, executeRaw },
      ),
    };

    const startConversation = jest
      .fn()
      .mockRejectedValueOnce(
        new LinkedInChannelException(
          'LinkedIn send cooldown active (95s remaining)',
          LinkedInChannelExceptionCode.RATE_LIMITED,
        ),
      );

    const service = new MessageCampaignBatchDeliveryService(
      { add: queueAdd } as never,
      workspaceOrmManager as never,
      {} as never,
      {} as never,
      {
        buildVariablesForPerson: jest
          .fn()
          .mockResolvedValue({ 'name.firstName': 'Ada' }),
      } as never,
      {} as never,
      {} as never,
      {
        findRunningCampaign: jest.fn().mockResolvedValue({
          id: 'camp-1',
          fromAddress: {
            primaryEmail: encodeLinkedInCampaignFromAddress(channelId),
          },
          bodyTemplate: 'Hey {{name.firstName}}!',
        }),
        finalizeCampaignIfComplete: jest.fn().mockResolvedValue(undefined),
      } as never,
      { scheduleRefresh: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      { startConversation } as never,
    );

    await service.processSendBatchJob({
      workspaceId: '20202020-1c25-4d02-bf25-6aeccf7ea419',
      campaignId: 'camp-1',
      messageChannelId: channelId,
      userWorkspaceId: 'uw-1',
      channelType: 'linkedin',
      recipients: [
        {
          messageId: 'del-1',
          personId: 'person-1',
          email: 'https://www.linkedin.com/in/ada',
        },
      ],
    });

    const [, settleParams] = executeRaw.mock.calls[0] as [
      string,
      { states: string[] },
    ];

    expect(settleParams.states).toEqual([CAMPAIGN_DELIVERY_STATE.QUEUED]);
    expect(queueAdd).toHaveBeenCalledTimes(1);
    expect(queueAdd.mock.invocationCallOrder[0]).toBeLessThan(
      executeRaw.mock.invocationCallOrder[0],
    );
    expect(queueAdd).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        rateLimitedAttemptCount: 1,
        channelType: 'linkedin',
      }),
      expect.objectContaining({
        delay: expect.any(Number),
      }),
    );
  });

  it('defers overnight active-hours LinkedIn campaign recipients using retryAfterMs', async () => {
    const executeRaw = jest.fn().mockResolvedValue([{ id: 'del-1' }]);
    const updateDelivery = jest.fn().mockResolvedValue({
      generatedMaps: [{ id: 'del-1' }],
    });
    const findPeople = jest
      .fn()
      .mockResolvedValue([
        { id: 'person-1', name: { firstName: 'Ada', lastName: 'Lovelace' } },
      ]);
    const queueAdd = jest.fn().mockResolvedValue(undefined);

    const workspaceOrmManager = {
      executeInWorkspaceContext: jest.fn((fn: () => Promise<unknown>) => fn()),
      getRepositoryWithoutPermissionChecks: jest.fn(
        (entity: { name?: string }) =>
          entity?.name === 'PersonWorkspaceEntity'
            ? { find: findPeople }
            : { update: updateDelivery, executeRaw },
      ),
    };

    const eightHoursMs = 8 * 60 * 60 * 1000;
    const startConversation = jest
      .fn()
      .mockRejectedValueOnce(
        new LinkedInChannelException(
          'LinkedIn account is outside configured active hours (8:00-20:00 UTC)',
          LinkedInChannelExceptionCode.RATE_LIMITED,
          { retryAfterMs: eightHoursMs },
        ),
      );

    const service = new MessageCampaignBatchDeliveryService(
      { add: queueAdd } as never,
      workspaceOrmManager as never,
      {} as never,
      {} as never,
      {
        buildVariablesForPerson: jest
          .fn()
          .mockResolvedValue({ 'name.firstName': 'Ada' }),
      } as never,
      {} as never,
      {} as never,
      {
        findRunningCampaign: jest.fn().mockResolvedValue({
          id: 'camp-1',
          fromAddress: {
            primaryEmail: encodeLinkedInCampaignFromAddress(channelId),
          },
          bodyTemplate: 'Hey {{name.firstName}}!',
        }),
        finalizeCampaignIfComplete: jest.fn().mockResolvedValue(undefined),
      } as never,
      { scheduleRefresh: jest.fn().mockResolvedValue(undefined) } as never,
      {} as never,
      { startConversation } as never,
    );

    await service.processSendBatchJob({
      workspaceId: '20202020-1c25-4d02-bf25-6aeccf7ea419',
      campaignId: 'camp-1',
      messageChannelId: channelId,
      userWorkspaceId: 'uw-1',
      channelType: 'linkedin',
      recipients: [
        {
          messageId: 'del-1',
          personId: 'person-1',
          email: 'https://www.linkedin.com/in/ada',
        },
      ],
    });

    expect(queueAdd).toHaveBeenCalledTimes(1);
    const delay = (queueAdd.mock.calls[0][2] as { delay: number }).delay;

    expect(delay).toBeGreaterThanOrEqual(eightHoursMs);
    expect(delay).toBeLessThanOrEqual(eightHoursMs + 180_000);
  });
});
