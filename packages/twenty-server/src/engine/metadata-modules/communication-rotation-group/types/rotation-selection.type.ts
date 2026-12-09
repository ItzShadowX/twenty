export type RotationActionKind =
  | 'EMAIL'
  | 'LINKEDIN_CONNECTION'
  | 'LINKEDIN_DM';

export type RotationMemberEligibilityReason =
  | 'OK'
  | 'DISABLED'
  | 'ARCHIVED'
  | 'AUTH_FAILED'
  | 'SYNC_PAUSED'
  | 'THROTTLED'
  | 'QUARANTINED'
  | 'ROTATION_OPTED_OUT'
  | 'OUTSIDE_ACTIVE_HOURS'
  | 'DAILY_CAP'
  | 'COOLDOWN'
  | 'NOT_SEND_CAPABLE';

export type RotationMemberEligibility = {
  eligible: boolean;
  isHealthy: boolean;
  reason: RotationMemberEligibilityReason;
  retryAt: Date | null;
  sentToday: number;
  effectiveDailyCap: number | null;
  isWarmingUp?: boolean;
};

export type SelectedRotationSender = {
  senderType: 'EMAIL_GROUP' | 'CONNECTED_ACCOUNT' | 'LINKEDIN_CHANNEL';
  messageChannelId: string;
  connectedAccountId: string;
  fromAddress: string | null;
  displayName?: string | null;
  senderKey: string;
};

export type RotationSelectionResult =
  | {
      status: 'SELECTED';
      sender: SelectedRotationSender;
    }
  | {
      status: 'DEFER';
      retryAt: Date;
      reason: string;
    }
  | {
      status: 'UNAVAILABLE';
      reason: string;
    };
