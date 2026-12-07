import { Injectable } from '@nestjs/common';

import { type EmailingDomainDriverInterface } from 'src/engine/core-modules/emailing-domain/drivers/interfaces/emailing-domain-driver.interface';
import { LogEmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/log/services/log-emailing-domain-driver.service';
import { WorkspaceSmtpEmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/smtp/services/workspace-smtp-emailing-domain-driver.service';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import { EmailGroupAccessService } from 'src/engine/core-modules/emailing-domain/services/email-group-access.service';
import { DriverFactoryBase } from 'src/engine/core-modules/twenty-config/dynamic-factory.base';
import { ConfigGroupHashService } from 'src/engine/core-modules/twenty-config/services/config-group-hash.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

@Injectable()
export class EmailingDomainDriverFactory extends DriverFactoryBase<EmailingDomainDriverInterface> {
  constructor(
    twentyConfigService: TwentyConfigService,
    configGroupHashService: ConfigGroupHashService,
    private readonly workspaceSmtpEmailingDomainDriver: WorkspaceSmtpEmailingDomainDriver,
    private readonly logEmailingDomainDriver: LogEmailingDomainDriver,
    private readonly emailGroupAccessService: EmailGroupAccessService,
  ) {
    super(twentyConfigService, configGroupHashService);
  }

  override getCurrentDriver(): EmailingDomainDriverInterface {
    this.emailGroupAccessService.validateEmailGroupAccessOrThrow();

    return super.getCurrentDriver();
  }

  protected buildConfigKey(): string {
    const driver = this.twentyConfigService.get('EMAILING_DOMAIN_DRIVER');

    switch (driver) {
      case EmailingDomainDriver.SMTP:
        return 'smtp';
      case EmailingDomainDriver.LOG:
        return 'log';
      default:
        throw new Error(`Unsupported emailing domain driver: ${driver}`);
    }
  }

  protected createDriver(): EmailingDomainDriverInterface {
    const driver = this.twentyConfigService.get('EMAILING_DOMAIN_DRIVER');

    switch (driver) {
      case EmailingDomainDriver.SMTP:
        return this.workspaceSmtpEmailingDomainDriver;
      case EmailingDomainDriver.LOG:
        return this.logEmailingDomainDriver;
      default:
        throw new Error(`Invalid emailing domain driver: ${driver}`);
    }
  }
}
