import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CacheStorageModule } from 'src/engine/core-modules/cache-storage/cache-storage.module';
import { RedisClientModule } from 'src/engine/core-modules/redis-client/redis-client.module';
import { TwentyConfigModule } from 'src/engine/core-modules/twenty-config/twenty-config.module';
import { WorkflowVersionEntity } from 'src/engine/core-modules/workflow/entities/workflow-version.entity';
import { CommunicationRotationGroupMemberEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group-member.entity';
import { CommunicationRotationGroupEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group.entity';
import { CommunicationRotationGroupResolver } from 'src/engine/metadata-modules/communication-rotation-group/resolvers/communication-rotation-group.resolver';
import { CommunicationRotationGroupInsightsService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-insights.service';
import { CommunicationRotationGroupMetadataService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-metadata.service';
import { CommunicationRotationService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation.service';
import { ConnectedAccountEntity } from 'src/engine/metadata-modules/connected-account/entities/connected-account.entity';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { PermissionsModule } from 'src/engine/permissions/permissions.module';
import { TwentyOrmModule } from 'src/engine/twenty-orm/twenty-orm.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CommunicationRotationGroupEntity,
      CommunicationRotationGroupMemberEntity,
      MessageChannelEntity,
      ConnectedAccountEntity,
      WorkflowVersionEntity,
    ]),
    CacheStorageModule,
    RedisClientModule,
    TwentyConfigModule,
    PermissionsModule,
    TwentyOrmModule,
  ],
  providers: [
    CommunicationRotationService,
    CommunicationRotationGroupMetadataService,
    CommunicationRotationGroupInsightsService,
    CommunicationRotationGroupResolver,
  ],
  exports: [
    CommunicationRotationService,
    CommunicationRotationGroupMetadataService,
    CommunicationRotationGroupInsightsService,
  ],
})
export class CommunicationRotationGroupMetadataModule {}
