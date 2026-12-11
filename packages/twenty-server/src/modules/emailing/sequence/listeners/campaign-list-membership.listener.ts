import { Injectable } from '@nestjs/common';

import { MessageCampaignStatus } from 'twenty-shared/types';
import {
  type ObjectRecordCreateEvent,
  type ObjectRecordDeleteEvent,
  type ObjectRecordDestroyEvent,
  type ObjectRecordRestoreEvent,
} from 'twenty-shared/database-events';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { OnDatabaseBatchEvent } from 'src/engine/workspace-event-emitter/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/workspace-event-emitter/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { STOP_REMOVED_LIST_MEMBER_ENROLLMENTS_JOB } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { CampaignEnrollmentQueueService } from 'src/modules/emailing/sequence/services/campaign-enrollment-queue.service';
import { type StopRemovedListMemberEnrollmentsJobData } from 'src/modules/emailing/sequence/types/advance-campaign-enrollment-job-data.type';
import { MessageCampaignWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-campaign.workspace-entity';
import { type MessageListMemberWorkspaceEntity } from 'src/modules/emailing/standard-objects/message-list-member.workspace-entity';

type ListMembership = Pick<
  MessageListMemberWorkspaceEntity,
  'listId' | 'personId'
>;

@Injectable()
export class CampaignListMembershipListener {
  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    private readonly enrollmentQueueService: CampaignEnrollmentQueueService,
    @InjectMessageQueue(MessageQueue.campaignQueue)
    private readonly campaignQueueService: MessageQueueService,
  ) {}

  @OnDatabaseBatchEvent('messageListMember', DatabaseEventAction.CREATED)
  async handleCreatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<ListMembership>>,
  ): Promise<void> {
    await this.syncContinuousCampaigns({
      workspaceId: payload.workspaceId,
      memberships: payload.events.map((event) => event.properties.after),
    });
  }

  @OnDatabaseBatchEvent('messageListMember', DatabaseEventAction.RESTORED)
  async handleRestoredEvent(
    payload: WorkspaceEventBatch<ObjectRecordRestoreEvent<ListMembership>>,
  ): Promise<void> {
    await this.syncContinuousCampaigns({
      workspaceId: payload.workspaceId,
      memberships: payload.events.map((event) => event.properties.after),
    });
  }

  @OnDatabaseBatchEvent('messageListMember', DatabaseEventAction.DELETED)
  async handleDeletedEvent(
    payload: WorkspaceEventBatch<ObjectRecordDeleteEvent<ListMembership>>,
  ): Promise<void> {
    await this.queueStopRemovedEnrollments({
      workspaceId: payload.workspaceId,
      memberships: payload.events.map((event) => event.properties.before),
    });
  }

  @OnDatabaseBatchEvent('messageListMember', DatabaseEventAction.DESTROYED)
  async handleDestroyedEvent(
    payload: WorkspaceEventBatch<ObjectRecordDestroyEvent<ListMembership>>,
  ): Promise<void> {
    await this.queueStopRemovedEnrollments({
      workspaceId: payload.workspaceId,
      memberships: payload.events.map((event) => event.properties.before),
    });
  }

  private async syncContinuousCampaigns({
    workspaceId,
    memberships,
  }: {
    workspaceId: string;
    memberships: (ListMembership | undefined)[];
  }): Promise<void> {
    const listIds = [
      ...new Set(
        memberships.map((membership) => membership?.listId).filter(isDefined),
      ),
    ];

    if (listIds.length === 0) {
      return;
    }

    const campaigns = await this.workspaceOrmManager.executeInWorkspaceContext(
      () =>
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(MessageCampaignWorkspaceEntity)
          .find({
            where: {
              listId: In(listIds),
              mode: 'SEQUENCE',
              enrollmentMode: 'CONTINUOUS',
              status: MessageCampaignStatus.ACTIVE,
            },
            select: ['id'],
          }),
      buildSystemAuthContext(workspaceId),
    );

    for (const campaign of campaigns) {
      await this.enrollmentQueueService.queueListEnrollmentSync({
        workspaceId,
        campaignId: campaign.id,
      });
    }
  }

  private async queueStopRemovedEnrollments({
    workspaceId,
    memberships,
  }: {
    workspaceId: string;
    memberships: (ListMembership | undefined)[];
  }): Promise<void> {
    const removedMembers = memberships
      .filter(isDefined)
      .filter(
        (membership) =>
          isDefined(membership.listId) && isDefined(membership.personId),
      )
      .map(({ listId, personId }) => ({ listId, personId }));

    if (removedMembers.length === 0) {
      return;
    }

    await this.campaignQueueService.add<StopRemovedListMemberEnrollmentsJobData>(
      STOP_REMOVED_LIST_MEMBER_ENROLLMENTS_JOB,
      { workspaceId, removedMembers },
      { isWorkspaceJob: true, workspaceId, retryLimit: 3 },
    );
  }
}
