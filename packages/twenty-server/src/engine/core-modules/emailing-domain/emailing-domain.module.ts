import { Module } from '@nestjs/common';

import { BillingModule } from 'src/engine/core-modules/billing/billing.module';
import { EmailingDomainDriverFactory } from 'src/engine/core-modules/emailing-domain/drivers/emailing-domain-driver.factory';
import { LogEmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/log/services/log-emailing-domain-driver.service';
import { WorkspaceSmtpEmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/smtp/services/workspace-smtp-emailing-domain-driver.service';
import { EmailGroupAccessService } from 'src/engine/core-modules/emailing-domain/services/email-group-access.service';
import { EmailingDomainService } from 'src/engine/core-modules/emailing-domain/services/emailing-domain.service';
import { UnsubscribeContentService } from 'src/engine/core-modules/emailing-domain/services/unsubscribe-content.service';
import { UnsubscribeTokenService } from 'src/engine/core-modules/emailing-domain/services/unsubscribe-token.service';
import { EnterpriseModule } from 'src/engine/core-modules/enterprise/enterprise.module';
import { PermissionsModule } from 'src/engine/permissions/permissions.module';
import { SecretEncryptionModule } from 'src/engine/core-modules/secret-encryption/secret-encryption.module';
import { MessagingSmtpDriverModule } from 'src/modules/messaging/message-import-manager/drivers/smtp/messaging-smtp-driver.module';

@Module({
  imports: [
    PermissionsModule,
    SecretEncryptionModule,
    BillingModule,
    EnterpriseModule,
    MessagingSmtpDriverModule,
  ],
  exports: [
    EmailingDomainService,
    EmailingDomainDriverFactory,
    UnsubscribeTokenService,
    EmailGroupAccessService,
  ],
  providers: [
    EmailGroupAccessService,
    EmailingDomainService,
    UnsubscribeTokenService,
    UnsubscribeContentService,
    EmailingDomainDriverFactory,
    WorkspaceSmtpEmailingDomainDriver,
    LogEmailingDomainDriver,
  ],
})
export class EmailingDomainModule {}
