import { SidePanelPageComponentInstanceContext } from '@/side-panel/states/contexts/SidePanelPageComponentInstanceContext';
import { createAtomComponentState } from '@/ui/utilities/state/jotai/utils/createAtomComponentState';

export type CampaignSequenceSidePanelContext = {
  campaignId: string;
  stepId?: string;
  parentStepId?: string;
  branchId?: string;
};

export const campaignSequenceSidePanelComponentState =
  createAtomComponentState<CampaignSequenceSidePanelContext | null>({
    key: 'campaignSequenceSidePanelComponentState',
    defaultValue: null,
    componentInstanceContext: SidePanelPageComponentInstanceContext,
  });
