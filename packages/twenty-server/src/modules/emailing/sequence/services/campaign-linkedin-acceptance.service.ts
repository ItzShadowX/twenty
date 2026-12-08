import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { ConnectedAccountProvider } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { IsNull, Repository } from 'typeorm';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignEngagementSignalService } from 'src/modules/emailing/sequence/services/campaign-engagement-signal.service';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { LinkedInChannelCredentialsService } from 'src/modules/messaging/linkedin/services/linkedin-channel-credentials.service';
import { LinkedInVoyagerClientService } from 'src/modules/messaging/linkedin/services/linkedin-voyager-client.service';
import { extractLinkedInVanitySlug } from 'src/modules/messaging/linkedin/utils/linkedin-voyager.utils';

@Injectable()
export class CampaignLinkedInAcceptanceService {
  private readonly logger = new Logger(CampaignLinkedInAcceptanceService.name);

  constructor(
    private readonly workspaceOrmManager: WorkspaceOrmManager,
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
    private readonly credentialsService: LinkedInChannelCredentialsService,
    private readonly voyagerClient: LinkedInVoyagerClientService,
    private readonly signalService: CampaignEngagementSignalService,
  ) {}

  async pollAcceptedConnectionsForWorkspace(
    workspaceId: string,
  ): Promise<number> {
    const authContext = buildSystemAuthContext(workspaceId);

    const pendingDeliveries =
      await this.workspaceOrmManager.executeInWorkspaceContext(
        () =>
          this.workspaceOrmManager
            .getRepositoryWithoutPermissionChecks(
              CampaignDeliveryWorkspaceEntity,
              { shouldSkipEventEmission: true },
            )
            .find({
              where: {
                channel: 'LINKEDIN_CONNECTION',
                state: CAMPAIGN_DELIVERY_STATE.SENT,
                acceptedAt: IsNull(),
              },
              select: ['id', 'senderKey', 'recipientEmail'],
            }),
        authContext,
      );

    if (pendingDeliveries.length === 0) {
      return 0;
    }

    const deliveriesByChannelId = new Map<
      string,
      Array<{ id: string; vanitySlug: string }>
    >();

    for (const delivery of pendingDeliveries) {
      const channelId = delivery.senderKey?.startsWith('linkedin_channel:')
        ? delivery.senderKey.slice('linkedin_channel:'.length)
        : null;
      const vanitySlug = extractLinkedInVanitySlug(delivery.recipientEmail);

      if (!isDefined(channelId) || !isDefined(vanitySlug)) {
        continue;
      }

      const list = deliveriesByChannelId.get(channelId) ?? [];

      list.push({ id: delivery.id, vanitySlug: vanitySlug.toLowerCase() });
      deliveriesByChannelId.set(channelId, list);
    }

    let acceptedCount = 0;

    for (const [channelId, pending] of deliveriesByChannelId.entries()) {
      const channel = await this.messageChannelRepository.findOne({
        where: { id: channelId, workspaceId },
        relations: ['connectedAccount'],
      });

      if (
        !isDefined(channel?.connectedAccount) ||
        channel.connectedAccount.provider !==
          ConnectedAccountProvider.LINKEDIN ||
        isDefined(channel.connectedAccount.authFailedAt)
      ) {
        continue;
      }

      try {
        const credentials = this.credentialsService.extractCredentialsOrThrow(
          channel.connectedAccount,
        );
        const clientOptions = this.credentialsService.buildClientOptions(
          channel.connectedAccount,
        );
        const recentConnections =
          await this.voyagerClient.fetchRecentConnections(
            credentials,
            50,
            clientOptions,
          );
        const connectedSlugs = new Set(
          recentConnections
            .map((connection) => connection.publicIdentifier?.toLowerCase())
            .filter(isDefined),
        );

        for (const item of pending) {
          if (connectedSlugs.has(item.vanitySlug)) {
            await this.signalService.onLinkedInConnectionAccepted({
              workspaceId,
              deliveryId: item.id,
            });
            acceptedCount += 1;
          }
        }
      } catch (error) {
        this.logger.warn(
          `Failed polling LinkedIn connection acceptances for channel ${channelId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return acceptedCount;
  }
}
