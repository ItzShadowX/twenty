import { useAtomValue } from 'jotai';
import { useContext } from 'react';
import { isDefined } from 'twenty-shared/utils';

import { campaignIdByCoreWorkflowIdFamilyState } from '@/activities/emails/sequence/states/campaignIdByCoreWorkflowIdFamilyState';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { workflowVisualizerWorkflowIdComponentState } from '@/workflow/states/workflowVisualizerWorkflowIdComponentState';
import { WorkflowVisualizerComponentInstanceContext } from '@/workflow/workflow-diagram/states/contexts/WorkflowVisualizerComponentInstanceContext';

export const useCampaignIdForCurrentWorkflow = () => {
  const visualizerContext = useContext(
    WorkflowVisualizerComponentInstanceContext,
  );
  const instanceId = visualizerContext?.instanceId;

  const workflowId = useAtomValue(
    workflowVisualizerWorkflowIdComponentState.atomFamily({
      instanceId: instanceId ?? '__none__',
    }),
  );
  const campaignIdByCoreWorkflowId = useAtomFamilyStateValue(
    campaignIdByCoreWorkflowIdFamilyState,
    workflowId ?? '',
  );

  return {
    campaignId:
      isDefined(instanceId) && isDefined(workflowId)
        ? campaignIdByCoreWorkflowId
        : null,
    isCampaignWorkflow:
      isDefined(instanceId) &&
      isDefined(workflowId) &&
      isDefined(campaignIdByCoreWorkflowId),
  };
};
