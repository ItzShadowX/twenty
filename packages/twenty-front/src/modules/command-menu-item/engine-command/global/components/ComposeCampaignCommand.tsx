import { doNotTranslate } from 'twenty-shared/i18n';
import { AppPath, StandardObjectNameSingular } from 'twenty-shared/types';
import {
  buildDefaultCampaignSendingSchedule,
  buildDefaultOneStepEmailSequence,
} from 'twenty-shared/utils';
import { v4 } from 'uuid';

import { HeadlessEngineCommandWrapperEffect } from '@/command-menu-item/engine-command/components/HeadlessEngineCommandWrapperEffect';
import { useDateTimeFormat } from '@/localization/hooks/useDateTimeFormat';
import { useCreateOneRecord } from '@/object-record/hooks/useCreateOneRecord';
import { useNavigateApp } from '~/hooks/useNavigateApp';

export const ComposeCampaignCommand = () => {
  const navigateApp = useNavigateApp();
  const { timeZone } = useDateTimeFormat();

  const { createOneRecord: createMessageCampaign } = useCreateOneRecord({
    objectNameSingular: StandardObjectNameSingular.MessageCampaign,
  });

  const handleExecute = async () => {
    const campaignId = v4();

    await createMessageCampaign({
      id: campaignId,
      mode: 'SEQUENCE',
      sequenceDefinition: buildDefaultOneStepEmailSequence(),
      sendingSchedule: buildDefaultCampaignSendingSchedule(
        timeZone || doNotTranslate('UTC'),
      ),
    });

    navigateApp(AppPath.RecordShowPage, {
      objectNameSingular: StandardObjectNameSingular.MessageCampaign,
      objectRecordId: campaignId,
    });
  };

  return <HeadlessEngineCommandWrapperEffect execute={handleExecute} ready />;
};
