import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { isNonEmptyString } from '@sniptt/guards';
import { MessageChannelType } from 'twenty-shared/types';
import { getDomainFromEmail, isDefined } from 'twenty-shared/utils';
import { Repository } from 'typeorm';

import {
  EmailingDomainDriverException,
  EmailingDomainDriverExceptionCode,
} from 'src/engine/core-modules/emailing-domain/drivers/exceptions/emailing-domain-driver.exception';
import { EmailingDomainDriverFactory } from 'src/engine/core-modules/emailing-domain/drivers/emailing-domain-driver.factory';
import { EmailingDomainDriver } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-driver.type';
import { type EmailingDomainBatchRecipient } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-batch-recipient.type';
import { type EmailingDomainEmailContent } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-email-content.type';
import { type EmailingDomainEmailTemplate } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-email-template.type';
import { type EmailingDomainSendEmailRequest } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-input.type';
import { type EmailingDomainSendEmailResult } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-result.type';
import { type EmailingDomainSendKind } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-kind.type';
import { type DeliverableRecipients } from 'src/engine/core-modules/emailing-domain/types/deliverable-recipients.type';
import { isSuppressionBlockingSend } from 'src/engine/core-modules/emailing-domain/utils/is-suppression-blocking-send.util';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { MessageChannelEntity } from 'src/engine/metadata-modules/message-channel/entities/message-channel.entity';
import { MessageSuppressionService } from 'src/modules/emailing/services/message-suppression.service';
import { type CampaignBatchSendOutcome } from 'src/modules/emailing/types/campaign-batch-send-outcome.type';
import { formatMessageFromHeader } from 'src/modules/messaging/message-outbound-manager/utils/format-message-from-header.util';

@Injectable()
export class EmailingDomainSenderService {
  constructor(
    private readonly emailingDomainDriverFactory: EmailingDomainDriverFactory,
    private readonly messageSuppressionService: MessageSuppressionService,
    private readonly twentyConfigService: TwentyConfigService,
    @InjectRepository(MessageChannelEntity)
    private readonly messageChannelRepository: Repository<MessageChannelEntity>,
  ) {}

  async sendEmail(
    workspaceId: string,
    messageChannelId: string,
    emailContent: EmailingDomainEmailContent,
  ): Promise<EmailingDomainSendEmailResult> {
    const emailGroupChannel = await this.findSendReadyEmailGroupChannelOrThrow({
      workspaceId,
      messageChannelId,
      fromAddress: emailContent.from,
    });

    const senderHandle = emailGroupChannel.connectedAccount.handle;
    const senderDomain =
      getDomainFromEmail(senderHandle)?.toLowerCase() ?? 'localhost';

    const recipients = await this.selectDeliverableRecipients(
      workspaceId,
      senderHandle,
      emailContent,
    );

    const replyTo = this.resolveReplyTo(emailContent, senderHandle);

    const emailToSend: EmailingDomainSendEmailRequest = {
      ...emailContent,
      from: formatMessageFromHeader({
        fromEmail: senderHandle,
        fromName: emailGroupChannel.displayName,
      }),
      workspaceId,
      domain: senderDomain,
      connectedAccountId: emailGroupChannel.connectedAccount.id,
      replyTo,
      to: recipients.to,
      cc: recipients.cc,
      bcc: recipients.bcc,
    };

    return this.emailingDomainDriverFactory
      .getCurrentDriver()
      .sendEmail(emailToSend);
  }

  async sendEmailBatch({
    workspaceId,
    messageChannelId,
    sendKind,
    from,
    template,
    recipients,
    unsubscribeTopicId,
  }: {
    workspaceId: string;
    messageChannelId: string;
    sendKind: EmailingDomainSendKind;
    from: string;
    template: EmailingDomainEmailTemplate;
    recipients: EmailingDomainBatchRecipient[];
    unsubscribeTopicId?: string;
  }): Promise<CampaignBatchSendOutcome> {
    const emailGroupChannel = await this.findSendReadyEmailGroupChannelOrThrow({
      workspaceId,
      messageChannelId,
      fromAddress: from,
    });

    const senderHandle = emailGroupChannel.connectedAccount.handle;
    const senderDomain =
      getDomainFromEmail(senderHandle)?.toLowerCase() ?? 'localhost';

    // Resolved here, immediately before the handoff, and never taken from the
    // caller: everything between choosing recipients and sending them is time
    // in which one of them can unsubscribe.
    const blockedAddresses = await this.findBlockedRecipientAddresses({
      workspaceId,
      sendKind,
      emailAddresses: recipients.map((recipient) => recipient.email),
      unsubscribeTopicId,
    });

    const deliverableRecipients: EmailingDomainBatchRecipient[] = [];
    const deliverableRecipientIndexes: number[] = [];
    const suppressedRecipientIndexes: number[] = [];

    recipients.forEach((recipient, recipientIndex) => {
      if (blockedAddresses.has(recipient.email.trim().toLowerCase())) {
        suppressedRecipientIndexes.push(recipientIndex);

        return;
      }

      deliverableRecipients.push(recipient);
      deliverableRecipientIndexes.push(recipientIndex);
    });

    if (deliverableRecipients.length === 0) {
      return { entries: [], suppressedRecipientIndexes };
    }

    const { entries } = await this.emailingDomainDriverFactory
      .getCurrentDriver()
      .sendEmailBatch({
        sendKind,
        workspaceId,
        domain: senderDomain,
        connectedAccountId: emailGroupChannel.connectedAccount.id,
        from: formatMessageFromHeader({
          fromEmail: senderHandle,
          fromName: emailGroupChannel.displayName,
        }),
        replyTo: [senderHandle],
        template,
        recipients: deliverableRecipients,
        unsubscribeTopicId,
      });

    return {
      entries: entries.map((entry) => ({
        recipientIndex: deliverableRecipientIndexes[entry.recipientIndex],
        messageId: entry.messageId,
        headerMessageId: entry.headerMessageId,
        errorMessage: entry.errorMessage,
      })),
      suppressedRecipientIndexes,
    };
  }

  // Exposed so a caller can tell who is deliverable before spending anything on
  // their behalf. It is an estimate for that purpose only: sendEmailBatch
  // resolves suppression again at the handoff, and that later answer is the one
  // that decides who is mailed.
  async findBlockedRecipientAddresses({
    workspaceId,
    sendKind,
    emailAddresses,
    unsubscribeTopicId,
  }: {
    workspaceId: string;
    sendKind: EmailingDomainSendKind;
    emailAddresses: string[];
    unsubscribeTopicId?: string;
  }): Promise<Set<string>> {
    const suppressions =
      await this.messageSuppressionService.findApplicableSuppressions({
        workspaceId,
        emailAddresses,
        unsubscribeTopicId,
      });

    return new Set(
      suppressions
        .filter((suppression) =>
          isSuppressionBlockingSend({
            sendKind,
            suppression,
            unsubscribeTopicId,
          }),
        )
        .map((suppression) => suppression.emailAddress),
    );
  }

  private async findSendReadyEmailGroupChannelOrThrow({
    workspaceId,
    messageChannelId,
    fromAddress,
  }: {
    workspaceId: string;
    messageChannelId: string;
    fromAddress: string;
  }): Promise<MessageChannelEntity> {
    const channel = await this.messageChannelRepository.findOne({
      where: {
        id: messageChannelId,
        workspaceId,
        type: MessageChannelType.EMAIL_GROUP,
      },
      relations: { connectedAccount: true },
    });

    if (!isDefined(channel) || !isDefined(channel.connectedAccount)) {
      throw new EmailingDomainDriverException(
        `Email channel ${messageChannelId} not found`,
        EmailingDomainDriverExceptionCode.NOT_FOUND,
      );
    }

    if (
      channel.connectedAccount.handle.trim().toLowerCase() !==
      fromAddress.trim().toLowerCase()
    ) {
      throw new EmailingDomainDriverException(
        `From address ${fromAddress} does not match email channel ${channel.connectedAccount.handle}`,
        EmailingDomainDriverExceptionCode.CONFIGURATION_ERROR,
      );
    }

    const isLogDriver =
      this.twentyConfigService.get('EMAILING_DOMAIN_DRIVER') ===
      EmailingDomainDriver.LOG;

    if (
      !isLogDriver &&
      !isDefined(channel.connectedAccount.connectionParameters?.SMTP)
    ) {
      throw new EmailingDomainDriverException(
        `Email channel ${channel.connectedAccount.handle} does not have SMTP configured`,
        EmailingDomainDriverExceptionCode.CONFIGURATION_ERROR,
      );
    }

    return channel;
  }

  private resolveReplyTo(
    emailContent: EmailingDomainEmailContent,
    senderHandle: string,
  ): string[] | undefined {
    if (isDefined(emailContent.replyTo) && emailContent.replyTo.length > 0) {
      return emailContent.replyTo;
    }

    return isNonEmptyString(senderHandle) ? [senderHandle] : undefined;
  }

  private async selectDeliverableRecipients(
    workspaceId: string,
    senderHandle: string,
    emailContent: EmailingDomainEmailContent,
  ): Promise<DeliverableRecipients> {
    const allRecipients = [
      ...emailContent.to,
      ...(emailContent.cc ?? []),
      ...(emailContent.bcc ?? []),
    ];

    const suppressions =
      await this.messageSuppressionService.findApplicableSuppressions({
        workspaceId,
        emailAddresses: allRecipients,
        unsubscribeTopicId: emailContent.unsubscribeTopicId,
      });

    const blockedAddresses = new Set(
      suppressions
        .filter((suppression) =>
          isSuppressionBlockingSend({
            sendKind: emailContent.sendKind,
            suppression,
            unsubscribeTopicId: emailContent.unsubscribeTopicId,
          }),
        )
        .map((suppression) => suppression.emailAddress),
    );

    const isDeliverable = (address: string): boolean =>
      !blockedAddresses.has(address.trim().toLowerCase());

    const to = emailContent.to.filter(isDeliverable);

    if (to.length === 0) {
      throw new EmailingDomainDriverException(
        `All primary recipients are suppressed for email channel ${senderHandle}`,
        EmailingDomainDriverExceptionCode.ALL_RECIPIENTS_SUPPRESSED,
      );
    }

    return {
      to,
      cc: emailContent.cc?.filter(isDeliverable),
      bcc: emailContent.bcc?.filter(isDeliverable),
    };
  }
}
