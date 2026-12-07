import { Injectable, Logger } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { v4 } from 'uuid';

import {
  EmailingDomainDriverException,
  EmailingDomainDriverExceptionCode,
} from 'src/engine/core-modules/emailing-domain/drivers/exceptions/emailing-domain-driver.exception';
import { type EmailingDomainDriverInterface } from 'src/engine/core-modules/emailing-domain/drivers/interfaces/emailing-domain-driver.interface';
import { type EmailingDomainSendEmailBatchRequest } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-batch-request.type';
import { type EmailingDomainSendEmailBatchResult } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-batch-result.type';
import { type EmailingDomainSendEmailRequest } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-input.type';
import { type EmailingDomainSendEmailResult } from 'src/engine/core-modules/emailing-domain/drivers/types/emailing-domain-send-email-result.type';
import { UnsubscribeContentService } from 'src/engine/core-modules/emailing-domain/services/unsubscribe-content.service';
import { applyReplacementTags } from 'src/engine/core-modules/emailing-domain/utils/apply-replacement-tags.util';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

const SIMULATED_PROVIDER = { sendLatencyMs: 50, throttleFailureRatio: 0 };

@Injectable()
export class LogEmailingDomainDriver implements EmailingDomainDriverInterface {
  private readonly logger = new Logger(LogEmailingDomainDriver.name);

  constructor(
    private readonly twentyConfigService: TwentyConfigService,
    private readonly unsubscribeContentService: UnsubscribeContentService,
  ) {}

  private async simulateProviderCall(): Promise<void> {
    if (SIMULATED_PROVIDER.sendLatencyMs > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, SIMULATED_PROVIDER.sendLatencyMs),
      );
    }

    if (Math.random() < SIMULATED_PROVIDER.throttleFailureRatio) {
      throw new EmailingDomainDriverException(
        '[log-driver] simulated provider throttling',
        EmailingDomainDriverExceptionCode.TEMPORARY_ERROR,
      );
    }
  }

  async sendEmail(
    input: EmailingDomainSendEmailRequest,
  ): Promise<EmailingDomainSendEmailResult> {
    await this.simulateProviderCall();

    const unsubscribeBaseUrl = this.getServerOriginOrNull();
    const emailToSend = this.unsubscribeContentService.addTo(
      input,
      unsubscribeBaseUrl,
    );

    const messageId = `log-${v4()}`;

    const listUnsubscribe = emailToSend.headers?.find(
      (header) => header.name === 'List-Unsubscribe',
    )?.value;

    this.logger.log(
      `[log-driver] sendEmail → fake messageId=${messageId}\n` +
        `From: ${emailToSend.from}\n` +
        `To: ${emailToSend.to.join(',')}\n` +
        `Subject: ${emailToSend.subject}\n` +
        `List-Unsubscribe: ${listUnsubscribe ?? '(none)'}\n` +
        `Content Text: ${emailToSend.text}\n` +
        `Content HTML: ${emailToSend.html ?? '(none)'}`,
    );

    return {
      messageId,
      headerMessageId: null,
      deliveredRecipients: {
        to: emailToSend.to,
        cc: emailToSend.cc ?? [],
        bcc: emailToSend.bcc ?? [],
      },
    };
  }

  async sendEmailBatch(
    input: EmailingDomainSendEmailBatchRequest,
  ): Promise<EmailingDomainSendEmailBatchResult> {
    await this.simulateProviderCall();

    const unsubscribeBaseUrl = this.getServerOriginOrNull();
    const batchToSend = this.unsubscribeContentService.addToBatch(
      input,
      unsubscribeBaseUrl,
    );

    this.logger.log(
      `[log-driver] sendEmailBatch → ${batchToSend.recipients.length} destination(s) from ${batchToSend.from}`,
    );

    return {
      entries: batchToSend.recipients.map((recipient, index) => {
        const messageId = `log-${v4()}`;

        this.logger.log(
          `[log-driver] batch entry → fake messageId=${messageId}\n` +
            `To: ${recipient.email}\n` +
            `Subject: ${applyReplacementTags(batchToSend.template.subject, recipient.replacements)}\n` +
            `Content Text: ${applyReplacementTags(batchToSend.template.text, recipient.replacements)}\n` +
            `Content HTML: ${
              isNonEmptyString(batchToSend.template.html)
                ? applyReplacementTags(
                    batchToSend.template.html,
                    recipient.replacements,
                  )
                : '(none)'
            }`,
        );

        return {
          recipientIndex: index,
          messageId,
          headerMessageId: null,
          errorMessage: null,
        };
      }),
    };
  }

  private getServerOriginOrNull(): string | null {
    const serverUrl = this.twentyConfigService.get('SERVER_URL');

    if (!isNonEmptyString(serverUrl)) {
      return null;
    }

    try {
      return new URL(serverUrl).origin;
    } catch {
      return null;
    }
  }
}
