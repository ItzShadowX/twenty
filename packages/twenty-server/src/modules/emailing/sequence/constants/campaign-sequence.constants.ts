import { type CampaignEnrollmentStatus } from 'twenty-shared/types';

export const CAMPAIGN_ENROLLMENT_WAKE_UP_OWNER_TYPE = 'CAMPAIGN_ENROLLMENT';

export const ADVANCE_CAMPAIGN_ENROLLMENT_JOB = 'AdvanceCampaignEnrollmentJob';

export const MATERIALIZE_CAMPAIGN_ENROLLMENTS_JOB =
  'MaterializeCampaignEnrollmentsJob';

export const STOP_REMOVED_LIST_MEMBER_ENROLLMENTS_JOB =
  'StopRemovedListMemberEnrollmentsJob';

export const CAMPAIGN_LIST_SYNC_DELAY_MS = 5_000;

export const RECOVER_WORKSPACE_CAMPAIGN_ENROLLMENTS_JOB =
  'RecoverWorkspaceCampaignEnrollmentsJob';

export const CAMPAIGN_ENROLLMENT_STRANDED_AFTER_MS = 15 * 60_000;

export const CAMPAIGN_ENROLLMENT_RECOVERY_BATCH_SIZE = 500;

export const DETECT_CAMPAIGN_REPLIES_JOB = 'DetectCampaignRepliesJob';

export const CAMPAIGN_ENROLLMENT_ID_NAMESPACE =
  '4e5a9c12-8b73-4f2e-9c41-6b2d8a1f3e90';

export const CAMPAIGN_STEP_DELIVERY_ID_NAMESPACE =
  '7a3d1f84-2e9c-4b5a-8d16-3c9f0e2a4b71';

export const CAMPAIGN_WORKFLOW_RUN_ID_NAMESPACE =
  'c8e2b6a1-5f49-4d37-b0c2-91a7e4d3f658';

export const CAMPAIGN_ENGAGEMENT_SIGNAL_TOKEN = Symbol(
  'CAMPAIGN_ENGAGEMENT_SIGNAL_TOKEN',
);

export const RUNNABLE_CAMPAIGN_ENROLLMENT_STATUSES: CampaignEnrollmentStatus[] =
  ['ENROLLED', 'ACTIVE', 'WAITING_DELAY', 'WAITING_SEND_SLOT'];

export const NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES: CampaignEnrollmentStatus[] =
  [...RUNNABLE_CAMPAIGN_ENROLLMENT_STATUSES, 'PAUSED'];
