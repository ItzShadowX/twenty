import { Injectable } from '@nestjs/common';

import { In } from 'typeorm';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import {
  EmailingDomainException,
  EmailingDomainExceptionCode,
} from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';

@Injectable()
export class EmailingDomainService {
  constructor(private readonly workspaceOrmManager: WorkspaceOrmManager) {}

  async validateNoCampaignSendingOrThrow(workspaceId: string): Promise<void> {
    const isCampaignSending =
      await this.workspaceOrmManager.executeInWorkspaceContext(async () => {
        return this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(CampaignDeliveryWorkspaceEntity)
          .exists({
            where: {
              state: In([
                CAMPAIGN_DELIVERY_STATE.QUEUED,
                CAMPAIGN_DELIVERY_STATE.SENDING,
              ]),
            },
          });
      }, buildSystemAuthContext(workspaceId));

    if (isCampaignSending) {
      throw new EmailingDomainException(
        `Workspace ${workspaceId} has a campaign sending`,
        EmailingDomainExceptionCode.EMAILING_DOMAIN_CAMPAIGN_SENDING,
      );
    }
  }
}
