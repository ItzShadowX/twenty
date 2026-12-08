import { InjectRepository } from '@nestjs/typeorm';

import {
  ConnectedAccountProvider,
  MessageChannelType,
} from 'twenty-shared/types';
import { isDefined, isPlainObject } from 'twenty-shared/utils';
import { WorkspaceActivationStatus } from 'twenty-shared/workspace';
import { IsNull, Repository } from 'typeorm';

import { SentryCronMonitor } from 'src/engine/core-modules/cron/sentry-cron-monitor.decorator';
import { ExceptionHandlerService } from 'src/engine/core-modules/exception-handler/exception-handler.service';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import {
  LinkedInMessagesFetchJob,
  type LinkedInMessagesFetchJobData,
} from 'src/modules/messaging/linkedin/jobs/linkedin-messages-fetch.job';

export const LINKEDIN_MESSAGES_FETCH_CRON_PATTERN = '*/5 * * * *';

@Processor(MessageQueue.cronQueue)
export class LinkedInMessagesFetchCronJob {
  constructor(
    @InjectMessageQueue(MessageQueue.messagingQueue)
    private readonly messageQueueService: MessageQueueService,
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly exceptionHandlerService: ExceptionHandlerService,
  ) {}

  @Process(LinkedInMessagesFetchCronJob.name)
  @SentryCronMonitor(
    LinkedInMessagesFetchCronJob.name,
    LINKEDIN_MESSAGES_FETCH_CRON_PATTERN,
  )
  async handle(): Promise<void> {
    const channels = await this.messageChannelRepository.find({
      where: {
        isSyncEnabled: true,
        type: MessageChannelType.APP,
        connectedAccount: {
          provider: ConnectedAccountProvider.LINKEDIN,
          authFailedAt: IsNull(),
          archivedAt: IsNull(),
        },
        workspace: {
          activationStatus: WorkspaceActivationStatus.ACTIVE,
          deletedAt: IsNull(),
        },
      },
      relations: { connectedAccount: true },
    });

    const nowMs = Date.now();

    for (const channel of channels) {
      if (
        isDefined(channel.throttleRetryAfter) &&
        channel.throttleRetryAfter.getTime() > nowMs
      ) {
        continue;
      }

      const claims = isPlainObject(channel.connectedAccount?.oidcTokenClaims)
        ? channel.connectedAccount.oidcTokenClaims
        : null;
      const nextPollAfter =
        isDefined(claims) && typeof claims.nextPollAfter === 'string'
          ? Date.parse(claims.nextPollAfter)
          : Number.NaN;

      if (Number.isFinite(nextPollAfter) && nextPollAfter > nowMs) {
        continue;
      }

      try {
        await this.messageQueueService.add<LinkedInMessagesFetchJobData>(
          LinkedInMessagesFetchJob.name,
          {
            workspaceId: channel.workspaceId,
            messageChannelId: channel.id,
          },
          {
            workspaceId: channel.workspaceId,
            isWorkspaceJob: true,
            deduplication: {
              id: `linkedin-sync:${channel.id}`,
              keepLastIfActive: true,
            },
          },
        );
      } catch (error) {
        this.exceptionHandlerService.captureExceptions([error], {
          workspace: {
            id: channel.workspaceId,
          },
        });
      }
    }
  }
}
