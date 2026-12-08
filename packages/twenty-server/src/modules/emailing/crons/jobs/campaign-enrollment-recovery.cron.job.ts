import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';

import chunk from 'lodash.chunk';
import { MessageCampaignStatus } from 'twenty-shared/types';
import { WorkspaceActivationStatus } from 'twenty-shared/workspace';
import { DataSource, Repository } from 'typeorm';

import { SentryCronMonitor } from 'src/engine/core-modules/cron/sentry-cron-monitor.decorator';
import { type CampaignWorkspaceJobData } from 'src/engine/core-modules/emailing-domain/types/campaign-workspace-job-data.type';
import { ExceptionHandlerService } from 'src/engine/core-modules/exception-handler/exception-handler.service';
import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { getWorkspaceSchemaName } from 'src/engine/workspace-datasource/utils/get-workspace-schema-name.util';
import { CAMPAIGN_ENROLLMENT_RECOVERY_CRON_PATTERN } from 'src/modules/emailing/constants/campaign-enrollment-recovery-cron-pattern.constant';
import { RECOVER_WORKSPACE_CAMPAIGN_ENROLLMENTS_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';

const WORKSPACE_BATCH_SIZE = 50;

// Not limited to workspaces with an email group: sequences also send from
// personal mailboxes, or send nothing at all.
@Processor(MessageQueue.cronQueue)
export class CampaignEnrollmentRecoveryCronJob {
  constructor(
    @InjectDataSource()
    private readonly coreDataSource: DataSource,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    @InjectMessageQueue(MessageQueue.campaignQueue)
    private readonly messageQueueService: MessageQueueService,
    private readonly exceptionHandlerService: ExceptionHandlerService,
  ) {}

  @Process(CampaignEnrollmentRecoveryCronJob.name)
  @SentryCronMonitor(
    CampaignEnrollmentRecoveryCronJob.name,
    CAMPAIGN_ENROLLMENT_RECOVERY_CRON_PATTERN,
  )
  async handle(): Promise<void> {
    const workspaces = await this.workspaceRepository.find({
      where: { activationStatus: WorkspaceActivationStatus.ACTIVE },
      select: ['id'],
    });

    for (const batch of chunk(workspaces, WORKSPACE_BATCH_SIZE)) {
      const results = await Promise.allSettled(
        batch.map(({ id }) => this.enqueueIfCampaignActive(id)),
      );

      for (const [index, result] of results.entries()) {
        if (result.status === 'rejected') {
          this.exceptionHandlerService.captureExceptions([result.reason], {
            workspace: { id: batch[index].id },
          });
        }
      }
    }
  }

  private async enqueueIfCampaignActive(workspaceId: string): Promise<void> {
    const activeCampaigns = await this.coreDataSource.query(
      `SELECT 1 FROM ${getWorkspaceSchemaName(workspaceId)}."messageCampaign" WHERE "status"::text = $1 AND "deletedAt" IS NULL LIMIT 1`,
      [MessageCampaignStatus.ACTIVE],
    );

    if (activeCampaigns.length === 0) {
      return;
    }

    await this.messageQueueService.add<CampaignWorkspaceJobData>(
      RECOVER_WORKSPACE_CAMPAIGN_ENROLLMENTS_JOB,
      { workspaceId },
      { workspaceId, isWorkspaceJob: true },
    );
  }
}
