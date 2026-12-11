import {
  type CampaignEnrollmentMode,
  type CampaignMode,
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  type EmailsMetadata,
} from 'twenty-shared/types';

import { BaseWorkspaceEntity } from 'src/engine/twenty-orm/base.workspace-entity';
import { type EntityRelation } from 'src/engine/workspace-manager/workspace-migration/types/entity-relation.interface';
import { type MessageListMemberWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-list-member.workspace-entity';
import { type MessageListWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-list.workspace-entity';
import { type MessageParticipantWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message-participant.workspace-entity';
import { type MessageWorkspaceEntity } from 'src/modules/messaging/common/standard-objects/message.workspace-entity';

export class MessageCampaignWorkspaceEntity extends BaseWorkspaceEntity {
  name: string;
  subject: string | null;
  bodyTemplate: string | null;
  fromAddress: EmailsMetadata | null;
  status: string;
  mode: CampaignMode;
  enrollmentMode: CampaignEnrollmentMode;
  coreWorkflowId: string | null;
  sequenceDefinition: CampaignSequenceDefinition | null;
  publishedSequenceDefinition: CampaignSequenceDefinition | null;
  sequenceVersionNumber: number;
  sendingSchedule: CampaignSendingSchedule | null;
  scheduledAt: Date | null;
  sentAt: Date | null;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  bouncedCount: number;
  complainedCount: number;
  skippedCount: number;
  uniqueClickCount: number;
  clickRate: number;
  uniqueOpenCount: number;
  openRate: number;
  enrolledCount: number;
  activeEnrollmentCount: number;
  completedEnrollmentCount: number;
  repliedCount: number;
  replyRate: number;
  unsubscribedCount: number;
  unsubscribeTopicId: string | null;
  list: EntityRelation<MessageListWorkspaceEntity> | null;
  listId: string | null;
  listMembers: EntityRelation<MessageListMemberWorkspaceEntity[]>;
  messages: EntityRelation<MessageWorkspaceEntity[]>;
  recipients: EntityRelation<MessageParticipantWorkspaceEntity[]>;
  searchVector: string;
}
