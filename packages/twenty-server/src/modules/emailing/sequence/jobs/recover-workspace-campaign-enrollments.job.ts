import { Scope } from '@nestjs/common';

import { type CampaignWorkspaceJobData } from 'src/engine/core-modules/emailing-domain/types/campaign-workspace-job-data.type';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { RECOVER_WORKSPACE_CAMPAIGN_ENROLLMENTS_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignEnrollmentRecoveryService } from 'src/modules/emailing/sequence/services/campaign-enrollment-recovery.service';

@Processor({
  queueName: MessageQueue.campaignQueue,
  scope: Scope.REQUEST,
})
export class RecoverWorkspaceCampaignEnrollmentsJob {
  constructor(
    private readonly campaignEnrollmentRecoveryService: CampaignEnrollmentRecoveryService,
  ) {}

  @Process(RECOVER_WORKSPACE_CAMPAIGN_ENROLLMENTS_JOB)
  async handle({ workspaceId }: CampaignWorkspaceJobData): Promise<void> {
    await this.campaignEnrollmentRecoveryService.recoverWorkspace(workspaceId);
  }
}
