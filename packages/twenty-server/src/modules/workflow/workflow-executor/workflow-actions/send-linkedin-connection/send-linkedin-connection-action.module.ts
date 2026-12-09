import { Module } from '@nestjs/common';

import { CommunicationRotationGroupMetadataModule } from 'src/engine/metadata-modules/communication-rotation-group/communication-rotation-group-metadata.module';
import { LinkedInChannelModule } from 'src/modules/messaging/linkedin/linkedin-channel.module';
import { SendLinkedInConnectionWorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-connection/send-linkedin-connection.workflow-action';

@Module({
  imports: [LinkedInChannelModule, CommunicationRotationGroupMetadataModule],
  providers: [SendLinkedInConnectionWorkflowAction],
  exports: [SendLinkedInConnectionWorkflowAction],
})
export class SendLinkedInConnectionActionModule {}
