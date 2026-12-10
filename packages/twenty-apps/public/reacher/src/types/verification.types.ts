export type VerificationStatus =
  | 'SAFE'
  | 'RISKY'
  | 'INVALID'
  | 'UNKNOWN'
  | 'PENDING'
  | 'ERROR';

export type ReacherReachability = 'safe' | 'risky' | 'invalid' | 'unknown';

export type ReacherApiVersion = 'v0' | 'v1';

export type ReacherCheckEmailResponse = {
  input?: string;
  is_reachable: ReacherReachability;
  misc?: {
    is_disposable?: boolean;
    is_role_account?: boolean;
    is_b2c?: boolean;
    gravatar_url?: string | null;
    haveibeenpwned?: unknown;
  } | null;
  mx?: {
    accepts_mail?: boolean;
    records?: string[];
  } | null;
  smtp?: {
    can_connect_smtp?: boolean;
    has_full_inbox?: boolean;
    is_catch_all?: boolean;
    is_deliverable?: boolean;
    is_disabled?: boolean;
  } | null;
  syntax?: {
    address?: string | null;
    domain?: string;
    is_valid_syntax?: boolean;
    username?: string;
    normalized_email?: string | null;
    suggestion?: string | null;
  } | null;
  debug?: {
    duration?: { secs?: number; nanos?: number };
  } | null;
};

export type VerificationResult = {
  status: VerificationStatus;
  reason: string;
  details: Record<string, unknown> | null;
  checkedEmail: string;
  checkedAt: string;
  isCatchAll: boolean | null;
  isDisposable: boolean | null;
  isRoleAccount: boolean | null;
};

export type EmailFieldSummary = { name: string; label: string };

export type VerificationTarget = {
  objectNameSingular: string;
  objectNamePlural: string;
  objectMetadataId?: string;
  labelPlural: string;
  emailFields: EmailFieldSummary[];
  isBuiltIn: boolean;
  provisionedFieldIds: string[];
  // Still set after the object loses its email fields, so uninstall can clean up.
  isActive: boolean;
  setupError?: string;
  isSetupPending?: boolean;
};

export type VerificationRecord = {
  id: string;
  updatedAt?: string | null;
  reacherStatus?: VerificationStatus | null;
  reacherCheckedEmail?: string | null;
  reacherLastCheckedAt?: string | null;
  [fieldName: string]: unknown;
};

export type VerifyRecordJobPayload = {
  objectNameSingular: string;
  recordId: string;
  emails: string[];
  force?: boolean;
};

export type VerifyRecordOutcome =
  | { outcome: 'verified'; status: VerificationStatus; fromCache: boolean }
  | {
      outcome: 'skipped';
      reason:
        | 'record-not-found'
        | 'email-changed'
        | 'no-email'
        | 'fresh'
        | 'no-target';
    }
  | { outcome: 'deferred'; reason: 'daily-limit'; delayMs: number }
  | { outcome: 'failed'; status: 'ERROR'; reason: string };

export type ReacherConfig = {
  apiUrl: string;
  apiToken?: string;
  apiVersion: ReacherApiVersion;
  requestTimeoutMs: number;
  requestsPerMinute: number;
  dailyLimit: number;
  verifyOnCreate: boolean;
  verifyOnEmailChange: boolean;
  backfillEnabled: boolean;
  reverifyAfterDays: number;
  freshnessDays: number;
};

export type ConnectionHealth = {
  success: boolean;
  apiUrl: string;
  hasToken: boolean;
  latencyMs: number;
  version?: string;
  error?: string;
};

export type ObjectVerificationSummary = {
  objectNameSingular: string;
  labelPlural: string;
  emailFields: EmailFieldSummary[];
  isBuiltIn: boolean;
  setupError?: string;
  isSetupPending?: boolean;
};
