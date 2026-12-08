import { t } from '@lingui/core/macro';
import { useStore } from 'jotai';
import { useCallback } from 'react';
import { SidePanelPages } from 'twenty-shared/types';
import {
  IconCalendarClock,
  IconPlus,
  IconSettingsAutomation,
} from 'twenty-ui/icon';
import { v4 } from 'uuid';

import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { campaignSequenceSidePanelComponentState } from '@/side-panel/pages/campaign-sequence/states/campaignSequenceSidePanelComponentState';

export const useOpenCampaignSequenceSidePanels = () => {
  const store = useStore();
  const { navigateSidePanelMenu } = useSidePanelMenu();

  const openStepCreate = useCallback(
    ({
      campaignId,
      parentStepId,
      branchId,
    }: {
      campaignId: string;
      parentStepId?: string;
      branchId?: string;
    }) => {
      const pageId = v4();

      store.set(
        campaignSequenceSidePanelComponentState.atomFamily({
          instanceId: pageId,
        }),
        { campaignId, parentStepId, branchId },
      );

      navigateSidePanelMenu({
        page: SidePanelPages.CampaignStepCreate,
        pageTitle: t`Add Step`,
        pageIcon: IconPlus,
        pageId,
      });
    },
    [navigateSidePanelMenu, store],
  );

  const openStepEdit = useCallback(
    ({
      campaignId,
      stepId,
      stepName,
    }: {
      campaignId: string;
      stepId: string;
      stepName?: string;
    }) => {
      const pageId = v4();

      store.set(
        campaignSequenceSidePanelComponentState.atomFamily({
          instanceId: pageId,
        }),
        { campaignId, stepId },
      );

      navigateSidePanelMenu({
        page: SidePanelPages.CampaignStepEdit,
        pageTitle: stepName || t`Edit Step`,
        pageIcon: IconSettingsAutomation,
        pageId,
      });
    },
    [navigateSidePanelMenu, store],
  );

  const openScheduleSettings = useCallback(
    (campaignId: string) => {
      const pageId = v4();

      store.set(
        campaignSequenceSidePanelComponentState.atomFamily({
          instanceId: pageId,
        }),
        { campaignId },
      );

      navigateSidePanelMenu({
        page: SidePanelPages.CampaignScheduleSettings,
        pageTitle: t`Schedule & Settings`,
        pageIcon: IconCalendarClock,
        pageId,
      });
    },
    [navigateSidePanelMenu, store],
  );

  return {
    openStepCreate,
    openStepEdit,
    openScheduleSettings,
  };
};
