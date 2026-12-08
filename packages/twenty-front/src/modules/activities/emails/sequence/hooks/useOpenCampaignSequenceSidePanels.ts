import { t } from '@lingui/core/macro';
import { useStore } from 'jotai';
import { useCallback } from 'react';
import { SidePanelPages } from 'twenty-shared/types';
import { IconClock } from 'twenty-ui/icon';
import { v4 } from 'uuid';

import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { campaignSequenceSidePanelComponentState } from '@/side-panel/pages/campaign-sequence/states/campaignSequenceSidePanelComponentState';

export const useOpenCampaignSequenceSidePanels = () => {
  const store = useStore();
  const { navigateSidePanelMenu } = useSidePanelMenu();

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
        pageIcon: IconClock,
        pageId,
      });
    },
    [navigateSidePanelMenu, store],
  );

  return {
    openScheduleSettings,
  };
};
