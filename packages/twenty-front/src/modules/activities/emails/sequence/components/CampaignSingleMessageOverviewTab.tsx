import { useLingui } from '@lingui/react/macro';

import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { useNumberFormat } from '@/localization/hooks/useNumberFormat';
import { CoreObjectRunInsightsOverview } from '@/object-core/components/CoreObjectRunInsightsOverview';

type CampaignSingleMessageOverviewTabProps = {
  campaign: MessageCampaign;
};

export const CampaignSingleMessageOverviewTab = ({
  campaign,
}: CampaignSingleMessageOverviewTabProps) => {
  const { t } = useLingui();
  const { formatNumber } = useNumberFormat();

  const formatRate = (count: number, total: number) =>
    total === 0
      ? { value: '-' }
      : { value: formatNumber(Math.round((count / total) * 100)), suffix: '%' };

  const stats = [
    { title: t`Sent`, value: formatNumber(campaign.sentCount) },
    { title: t`Delivered`, value: formatNumber(campaign.deliveredCount) },
    {
      title: t`Open rate`,
      ...formatRate(campaign.uniqueOpenCount, campaign.deliveredCount),
    },
    {
      title: t`Click rate`,
      ...formatRate(campaign.uniqueClickCount, campaign.deliveredCount),
    },
    { title: t`Bounced`, value: formatNumber(campaign.bouncedCount) },
    {
      title: t`Unsubscribed`,
      value: formatNumber(campaign.unsubscribedCount ?? 0),
    },
  ];

  return (
    <CoreObjectRunInsightsOverview
      hasInsights
      isLoading={false}
      hasError={false}
      stats={stats}
      statMinimumWidth={260}
      panels={[]}
    />
  );
};
