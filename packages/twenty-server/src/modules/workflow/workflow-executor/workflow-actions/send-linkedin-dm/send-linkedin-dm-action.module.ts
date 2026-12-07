import { Module } from '@nestjs/common';

import { LinkedInChannelModule } from 'src/modules/messaging/linkedin/linkedin-channel.module';
import { SendLinkedInDmWorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/send-linkedin-dm.workflow-action';

@Module({
  imports: [LinkedInChannelModule],
  providers: [SendLinkedInDmWorkflowAction],
  exports: [SendLinkedInDmWorkflowAction],
})
export class SendLinkedInDmActionModule {}
