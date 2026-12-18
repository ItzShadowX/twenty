import { Injectable, Logger } from '@nestjs/common';

import { CAMPAIGN_DELIVERY_STATE } from 'src/engine/core-modules/emailing-domain/constants/campaign-delivery-state.constant';
import { DELIVERY_REPORT_MESSAGE_ID_PREFIX } from 'src/engine/core-modules/emailing-domain/drivers/smtp/utils/build-delivery-report-request.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';
import { getCampaignDeliveryTableName } from 'src/modules/emailing/utils/get-campaign-delivery-table-name.util';

const REPORT_GRACE_PERIOD_MS = 4 * 24 * 60 * 60 * 1000;
const AUDIT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

type UnconfirmedSenderRow = {
  senderKey: string;
  unconfirmedCount: string;
  oldestSentAt: Date;
};

@Injectable()
export class CampaignDeliveryReportAuditService {
  private readonly logger = new Logger(CampaignDeliveryReportAuditService.name);

  constructor(private readonly workspaceOrmManager: WorkspaceOrmManager) {}

  async warnAboutUnconfirmedDeliveries({
    workspaceId,
  }: {
    workspaceId: string;
  }): Promise<void> {
    const now = Date.now();
    const tableName = getCampaignDeliveryTableName(workspaceId);

    const rows = await this.workspaceOrmManager.executeInWorkspaceContext(
      async () =>
        this.workspaceOrmManager
          .getRepositoryWithoutPermissionChecks(
            CampaignDeliveryWorkspaceEntity,
            { shouldSkipEventEmission: true },
          )
          .executeRaw<UnconfirmedSenderRow>(
            `SELECT "senderKey", COUNT(*) AS "unconfirmedCount", MIN("sentAt") AS "oldestSentAt"
             FROM ${tableName}
             WHERE "deletedAt" IS NULL
               AND "state" = :sentState
               AND "headerMessageId" LIKE :reportMessageIdPattern
               AND "deliveredAt" IS NULL AND "bouncedAt" IS NULL
               AND "sentAt" >= :windowStart AND "sentAt" < :reportDeadline
             GROUP BY "senderKey"`,
            {
              windowStart: new Date(now - AUDIT_WINDOW_MS),
              reportDeadline: new Date(now - REPORT_GRACE_PERIOD_MS),
              sentState: CAMPAIGN_DELIVERY_STATE.SENT,
              reportMessageIdPattern: `${DELIVERY_REPORT_MESSAGE_ID_PREFIX}%`,
            },
          ),
      buildSystemAuthContext(workspaceId),
    );

    for (const row of rows) {
      this.logger.warn(
        `Workspace ${workspaceId}: ${row.unconfirmedCount} campaign email(s) from ${row.senderKey} sent since ${new Date(row.oldestSentAt).toISOString()} never got a delivery report. Check SMTP DSN support, the mailbox sync and any mail filter that moves or deletes delivery reports.`,
      );
    }
  }
}
