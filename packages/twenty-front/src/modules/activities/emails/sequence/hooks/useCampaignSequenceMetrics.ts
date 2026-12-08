import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import {
  type CampaignStepMetrics,
  MessageCampaignStatus,
} from 'twenty-shared/types';

import { GET_MESSAGE_CAMPAIGN_STEP_METRICS } from '@/activities/emails/sequence/graphql/campaignSequenceOperations';

export const useCampaignSequenceMetrics = ({
  campaignId,
  status,
}: {
  campaignId: string;
  status: MessageCampaignStatus;
}) => {
  const shouldFetch = status !== MessageCampaignStatus.DRAFT;

  const { data } = useQuery<{
    messageCampaignStepMetrics: CampaignStepMetrics[];
  }>(GET_MESSAGE_CAMPAIGN_STEP_METRICS, {
    variables: { campaignId },
    skip: !shouldFetch,
    pollInterval: status === MessageCampaignStatus.ACTIVE ? 15_000 : 0,
    fetchPolicy: 'cache-and-network',
  });

  const metricsByStepId = useMemo(() => {
    const map = new Map<string, CampaignStepMetrics>();

    for (const metric of data?.messageCampaignStepMetrics ?? []) {
      map.set(metric.stepId, metric);
    }

    return map;
  }, [data]);

  return { metricsByStepId };
};
