import { type EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';

export interface BaseDriverConfig {
  driver: EmailingDomainDriver;
}

export interface WorkspaceSmtpDriverConfig extends BaseDriverConfig {
  driver: EmailingDomainDriver.SMTP;
}
