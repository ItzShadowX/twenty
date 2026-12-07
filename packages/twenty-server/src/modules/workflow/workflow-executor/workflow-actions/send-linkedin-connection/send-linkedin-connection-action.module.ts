import { Module } from '@nestjs/common';

import { LinkedInChannelModule } from 'src/modules/messaging/linkedin/linkedin-channel.module';
import { SendLinkedInConnectionWorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-connection/send-linkedin-connection.workflow-action';

@Module({
  imports: [LinkedInChannelModule],
  providers: [SendLinkedInConnectionWorkflowAction],
  exports: [SendLinkedInConnectionWorkflowAction],
})
export class SendLinkedInConnectionActionModule {}
