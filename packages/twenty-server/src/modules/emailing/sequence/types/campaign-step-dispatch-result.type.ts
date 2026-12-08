export type CampaignStepDispatchResult =
  | {
      outcome: 'SENT';
      deliveryId: string;
      messageId?: string | null;
      headerMessageId?: string | null;
      messageThreadId?: string | null;
    }
  | {
      outcome: 'SKIPPED';
      deliveryId: string;
      reason: string;
      continueSequence: boolean;
    }
  | {
      outcome: 'DEFER';
      retryAt: Date;
      reason: string;
    }
  | {
      outcome: 'FAILED';
      deliveryId: string;
      error: string;
    };
