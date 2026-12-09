import { Module } from '@nestjs/common';

import { CommunicationRotationGroupMetadataModule } from 'src/engine/metadata-modules/communication-rotation-group/communication-rotation-group-metadata.module';
import { LinkedInChannelModule } from 'src/modules/messaging/linkedin/linkedin-channel.module';
import { SendLinkedInDmWorkflowAction } from 'src/modules/workflow/workflow-executor/workflow-actions/send-linkedin-dm/send-linkedin-dm.workflow-action';

@Module({
  imports: [LinkedInChannelModule, CommunicationRotationGroupMetadataModule],
  providers: [SendLinkedInDmWorkflowAction],
  exports: [SendLinkedInDmWorkflowAction],
})
export class SendLinkedInDmActionModule {}
