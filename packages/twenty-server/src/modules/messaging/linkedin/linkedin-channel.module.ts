import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CacheLockModule } from 'src/engine/core-modules/cache-lock/cache-lock.module';
import { SecretEncryptionModule } from 'src/engine/core-modules/secret-encryption/secret-encryption.module';
import { ConnectedAccountMetadataModule } from 'src/engine/metadata-modules/connected-account/connected-account-metadata.module';
import { CommunicationRotationGroupMetadataModule } from 'src/engine/metadata-modules/communication-rotation-group/communication-rotation-group-metadata.module';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { MessageChannelMetadataModule } from 'src/engine/metadata-modules/message-channel/message-channel-metadata.module';
import { PermissionsModule } from 'src/engine/permissions/permissions.module';
import { MatchParticipantModule } from 'src/modules/match-participant/match-participant.module';
import { MessagingImportManagerModule } from 'src/modules/messaging/message-import-manager/messaging-import-manager.module';
import { LinkedInMessagesFetchCronCommand } from 'src/modules/messaging/linkedin/crons/commands/linkedin-messages-fetch.cron.command';
import { LinkedInMessagesFetchCronJob } from 'src/modules/messaging/linkedin/crons/jobs/linkedin-messages-fetch.cron.job';
import { LinkedInConnectionRequestJob } from 'src/modules/messaging/linkedin/jobs/linkedin-connection-request.job';
import { LinkedInMessageSendJob } from 'src/modules/messaging/linkedin/jobs/linkedin-message-send.job';
import { LinkedInMessagesFetchJob } from 'src/modules/messaging/linkedin/jobs/linkedin-messages-fetch.job';
import { LinkedInChannelResolver } from 'src/modules/messaging/linkedin/resolvers/linkedin-channel.resolver';
import { LinkedInBrowserLoginService } from 'src/modules/messaging/linkedin/services/linkedin-browser-login.service';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import { LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';
import { LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';
import { LinkedInMessageImportService } from 'src/modules/messaging/linkedin/services/linkedin-message-import.service';
import { LinkedInMessageSendService } from 'src/modules/messaging/linkedin/services/linkedin-message-send.service';
import { LinkedInSafetyGuardService } from 'src/modules/messaging/linkedin/services/linkedin-safety-guard.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([MessageChannelEntity, ConnectedAccountEntity]),
    CacheLockModule,
    SecretEncryptionModule,
    PermissionsModule,
    ConnectedAccountMetadataModule,
    CommunicationRotationGroupMetadataModule,
    forwardRef(() => MessageChannelMetadataModule),
    MessagingImportManagerModule,
    MatchParticipantModule,
  ],
  providers: [
    LinkedInVoyagerClientService,
    LinkedInSafetyGuardService,
    LinkedInChannelCredentialsService,
    LinkedInMessageImportService,
    LinkedInMessageSendService,
    LinkedInConnectionService,
    LinkedInChannelMetadataService,
    LinkedInBrowserLoginService,
    LinkedInChannelResolver,
    LinkedInMessagesFetchJob,
    LinkedInMessageSendJob,
    LinkedInConnectionRequestJob,
    LinkedInMessagesFetchCronJob,
    LinkedInMessagesFetchCronCommand,
  ],
  exports: [
    LinkedInChannelCredentialsService,
    LinkedInVoyagerClientService,
    LinkedInMessageSendService,
    LinkedInConnectionService,
    LinkedInChannelMetadataService,
    LinkedInMessagesFetchCronCommand,
  ],
})
export class LinkedInChannelModule {}
