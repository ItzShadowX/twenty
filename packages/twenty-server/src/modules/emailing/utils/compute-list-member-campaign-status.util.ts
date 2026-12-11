import { type MessageListMemberCampaignStatus } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES } from 'src/modules/emailing/sequence/constants/campaign-sequence.constants';
import { type ListMemberCampaignActivity } from 'src/modules/emailing/types/list-member-campaign-activity.type';

export type ListMemberCampaignStatusResult = {
  campaignStatus: MessageListMemberCampaignStatus;
  lastContactedAt: Date | null;
  repliedAt: Date | null;
};

const getEarliestDate = (dates: (Date | null)[]): Date | null =>
  dates
    .filter(isDefined)
    .reduce<Date | null>(
      (earliest, date) =>
        !isDefined(earliest) || date.getTime() < earliest.getTime()
          ? date
          : earliest,
      null,
    );

const computeCampaignStatus = (
  activity: ListMemberCampaignActivity,
  repliedAt: Date | null,
): MessageListMemberCampaignStatus => {
  const { enrollmentStatus } = activity;

  if (enrollmentStatus === 'EXITED_UNSUBSCRIBED' || activity.hasComplained) {
    return 'UNSUBSCRIBED';
  }

  if (activity.hasBounced || enrollmentStatus === 'EXITED_BOUNCED') {
    return 'BOUNCED';
  }

  if (isDefined(repliedAt) || enrollmentStatus === 'EXITED_REPLIED') {
    return 'REPLIED';
  }

  if (activity.hasEngaged) {
    return 'ENGAGED';
  }

  if (isDefined(activity.lastSentAt)) {
    return 'CONTACTED';
  }

  if (
    activity.hasPendingDelivery ||
    (isDefined(enrollmentStatus) &&
      NON_TERMINAL_CAMPAIGN_ENROLLMENT_STATUSES.includes(enrollmentStatus))
  ) {
    return 'IN_PROGRESS';
  }

  if (activity.hasFailedDelivery || enrollmentStatus === 'FAILED') {
    return 'FAILED';
  }

  if (activity.hasSkippedDelivery) {
    return 'SKIPPED';
  }

  if (enrollmentStatus === 'CANCELED') {
    return 'STOPPED';
  }

  return 'NOT_CONTACTED';
};

export const computeListMemberCampaignStatus = (
  activity: ListMemberCampaignActivity,
): ListMemberCampaignStatusResult => {
  const repliedAt = getEarliestDate([
    activity.firstRepliedAt,
    activity.enrollmentRepliedAt,
  ]);

  return {
    campaignStatus: computeCampaignStatus(activity, repliedAt),
    lastContactedAt: activity.lastSentAt,
    repliedAt,
  };
};
