import { computeListMemberCampaignStatus } from 'src/modules/emailing/utils/compute-list-member-campaign-status.util';
import { type ListMemberCampaignActivity } from 'src/modules/emailing/types/list-member-campaign-activity.type';

const buildActivity = (
  overrides: Partial<ListMemberCampaignActivity> = {},
): ListMemberCampaignActivity => ({
  personId: 'person-id',
  lastSentAt: null,
  firstRepliedAt: null,
  hasBounced: false,
  hasComplained: false,
  hasEngaged: false,
  hasPendingDelivery: false,
  hasFailedDelivery: false,
  hasSkippedDelivery: false,
  enrollmentStatus: null,
  enrollmentRepliedAt: null,
  ...overrides,
});

const SENT_AT = new Date('2026-06-01T10:00:00.000Z');

describe('computeListMemberCampaignStatus', () => {
  it.each([
    [
      'UNSUBSCRIBED',
      {
        lastSentAt: SENT_AT,
        hasBounced: true,
        enrollmentStatus: 'EXITED_UNSUBSCRIBED' as const,
      },
    ],
    ['UNSUBSCRIBED', { lastSentAt: SENT_AT, hasComplained: true }],
    [
      'BOUNCED',
      { lastSentAt: SENT_AT, hasBounced: true, firstRepliedAt: SENT_AT },
    ],
    ['BOUNCED', { enrollmentStatus: 'EXITED_BOUNCED' as const }],
    ['REPLIED', { lastSentAt: SENT_AT, firstRepliedAt: SENT_AT }],
    ['REPLIED', { enrollmentStatus: 'EXITED_REPLIED' as const }],
    ['ENGAGED', { lastSentAt: SENT_AT, hasEngaged: true }],
    [
      'CONTACTED',
      { lastSentAt: SENT_AT, enrollmentStatus: 'WAITING_DELAY' as const },
    ],
    ['CONTACTED', { lastSentAt: SENT_AT, enrollmentStatus: 'FAILED' as const }],
    ['IN_PROGRESS', { enrollmentStatus: 'ENROLLED' as const }],
    ['IN_PROGRESS', { enrollmentStatus: 'PAUSED' as const }],
    ['IN_PROGRESS', { hasPendingDelivery: true }],
    ['FAILED', { hasFailedDelivery: true }],
    ['FAILED', { enrollmentStatus: 'FAILED' as const }],
    [
      'SKIPPED',
      { hasSkippedDelivery: true, enrollmentStatus: 'COMPLETED' as const },
    ],
    ['STOPPED', { enrollmentStatus: 'CANCELED' as const }],
    ['NOT_CONTACTED', { enrollmentStatus: 'COMPLETED' as const }],
    ['NOT_CONTACTED', {}],
  ])('should return %s', (expectedStatus, overrides) => {
    expect(
      computeListMemberCampaignStatus(buildActivity(overrides)).campaignStatus,
    ).toBe(expectedStatus);
  });

  it('should keep the earliest reply across deliveries and the enrollment', () => {
    const earlierReply = new Date('2026-06-02T08:00:00.000Z');
    const laterReply = new Date('2026-06-03T08:00:00.000Z');

    expect(
      computeListMemberCampaignStatus(
        buildActivity({
          lastSentAt: SENT_AT,
          firstRepliedAt: laterReply,
          enrollmentRepliedAt: earlierReply,
        }),
      ),
    ).toEqual({
      campaignStatus: 'REPLIED',
      lastContactedAt: SENT_AT,
      repliedAt: earlierReply,
    });
  });
});
