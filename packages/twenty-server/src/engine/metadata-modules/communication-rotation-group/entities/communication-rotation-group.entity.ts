import { registerEnumType } from '@nestjs/graphql';

import {
  CommunicationChannelKind,
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
} from 'twenty-shared/types';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';

import { type CommunicationRotationGroupMemberEntity } from 'src/engine/metadata-modules/communication-rotation-group/entities/communication-rotation-group-member.entity';
import { WorkspaceRelatedEntity } from 'src/engine/workspace-manager/types/workspace-related-entity.type';

registerEnumType(CommunicationChannelKind, {
  name: 'CommunicationChannelKind',
});

registerEnumType(CommunicationRotationStrategy, {
  name: 'CommunicationRotationStrategy',
});

registerEnumType(CommunicationRotationStickyScope, {
  name: 'CommunicationRotationStickyScope',
});

@Entity({ name: 'communicationRotationGroup', schema: 'core' })
@Index(
  'IDX_COMM_ROTATION_GROUP_WORKSPACE_CHANNEL_NAME_UNIQUE',
  ['workspaceId', 'channelKind', 'name'],
  { unique: true },
)
@Index('IDX_COMM_ROTATION_GROUP_WORKSPACE_CHANNEL', [
  'workspaceId',
  'channelKind',
])
export class CommunicationRotationGroupEntity extends WorkspaceRelatedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false })
  name: string;

  @Column({ type: 'varchar', nullable: true })
  description: string | null;

  @Column({
    type: 'varchar',
    nullable: false,
  })
  channelKind: CommunicationChannelKind;

  @Column({
    type: 'varchar',
    nullable: false,
    default: CommunicationRotationStrategy.ROUND_ROBIN,
  })
  strategy: CommunicationRotationStrategy;

  @Column({ type: 'boolean', nullable: false, default: true })
  stickyPerRecipient: boolean;

  @Column({
    type: 'varchar',
    nullable: false,
    default: CommunicationRotationStickyScope.RECIPIENT,
  })
  stickyScope: CommunicationRotationStickyScope;

  @Column({ type: 'boolean', nullable: false, default: false })
  espMatchingEnabled: boolean;

  @Column({ type: 'integer', nullable: true, default: 5 })
  bounceRateQuarantineThreshold: number | null;

  @Column({ type: 'integer', nullable: false, default: 20 })
  quarantineMinSampleSize: number;

  @Column({ type: 'boolean', nullable: false, default: true })
  failoverEnabled: boolean;

  @Column({ type: 'boolean', nullable: false, default: false })
  autoAddNewChannels: boolean;

  @Column({ type: 'boolean', nullable: false, default: true })
  isActive: boolean;

  @OneToMany(
    'CommunicationRotationGroupMemberEntity',
    (member: CommunicationRotationGroupMemberEntity) => member.rotationGroup,
  )
  members: Relation<CommunicationRotationGroupMemberEntity[]>;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
