import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { MessageCampaignStatus } from 'twenty-shared/types';
import {
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStop,
  IconUserOff,
} from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { themeCssVariables } from 'twenty-ui/theme';

import { useCampaignSequenceActions } from '@/activities/emails/sequence/hooks/useCampaignSequenceActions';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';

const StyledActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const STATUS_COLORS: Record<
  MessageCampaignStatus,
  'gray' | 'blue' | 'green' | 'orange' | 'red'
> = {
  [MessageCampaignStatus.DRAFT]: 'gray',
  [MessageCampaignStatus.SCHEDULED]: 'blue',
  [MessageCampaignStatus.SENDING]: 'blue',
  [MessageCampaignStatus.ACTIVE]: 'green',
  [MessageCampaignStatus.PAUSED]: 'orange',
  [MessageCampaignStatus.SENT]: 'green',
  [MessageCampaignStatus.COMPLETED]: 'green',
  [MessageCampaignStatus.SENT_WITH_ERRORS]: 'red',
  [MessageCampaignStatus.CANCELED]: 'red',
};

type CampaignHeaderActionsProps = {
  campaign: MessageCampaign;
};

export const CampaignHeaderActions = ({
  campaign,
}: CampaignHeaderActionsProps) => {
  const { t } = useLingui();
  const {
    pauseSequence,
    resumeSequence,
    cancelSequence,
    setEnrollmentMode,
    isPausing,
    isResuming,
    isCanceling,
    isSettingEnrollmentMode,
  } = useCampaignSequenceActions();

  const isActive = campaign.status === MessageCampaignStatus.ACTIVE;
  const isPaused = campaign.status === MessageCampaignStatus.PAUSED;
  // A scheduled single message is canceled from the command menu instead.
  const isScheduledSequence =
    campaign.status === MessageCampaignStatus.SCHEDULED &&
    campaign.mode !== 'SINGLE_MESSAGE';
  const isEnrollingNewPeople =
    (isActive || isPaused) && campaign.enrollmentMode === 'CONTINUOUS';

  const statusLabels: Record<MessageCampaignStatus, string> = {
    [MessageCampaignStatus.DRAFT]: t`Draft`,
    [MessageCampaignStatus.SCHEDULED]: t`Scheduled`,
    [MessageCampaignStatus.SENDING]: t`Sending`,
    [MessageCampaignStatus.ACTIVE]: t`Active`,
    [MessageCampaignStatus.PAUSED]: t`Paused`,
    [MessageCampaignStatus.SENT]: t`Sent`,
    [MessageCampaignStatus.COMPLETED]: t`Completed`,
    [MessageCampaignStatus.SENT_WITH_ERRORS]: t`Sent with errors`,
    [MessageCampaignStatus.CANCELED]: t`Canceled`,
  };

  return (
    <StyledActions>
      <Status color={STATUS_COLORS[campaign.status] ?? 'gray'}>
        {statusLabels[campaign.status]}
      </Status>
      {isEnrollingNewPeople && (
        <Status color="blue">{t`Enrolling new people`}</Status>
      )}
      {isEnrollingNewPeople && (
        <Button
          size="sm"
          variant="outline"
          startIcon={<IconUserOff size={14} />}
          disabled={isSettingEnrollmentMode}
          onClick={() => {
            void setEnrollmentMode({
              campaignId: campaign.id,
              enrollmentMode: 'AT_LAUNCH',
            });
          }}
        >
          {t`Stop enrolling`}
        </Button>
      )}
      {isActive && (
        <Button
          size="sm"
          variant="outline"
          startIcon={<IconPlayerPause size={14} />}
          disabled={isPausing}
          onClick={() => {
            void pauseSequence(campaign.id);
          }}
        >
          {t`Pause`}
        </Button>
      )}
      {isPaused && (
        <Button
          size="sm"
          variant="solid"
          color="accent"
          startIcon={<IconPlayerPlay size={14} />}
          disabled={isResuming}
          onClick={() => {
            void resumeSequence(campaign.id);
          }}
        >
          {t`Resume`}
        </Button>
      )}
      {(isScheduledSequence || isActive || isPaused) && (
        <Button
          size="sm"
          variant="outline"
          color="danger"
          startIcon={<IconPlayerStop size={14} />}
          disabled={isCanceling}
          onClick={() => {
            void cancelSequence(campaign.id);
          }}
        >
          {t`Cancel`}
        </Button>
      )}
    </StyledActions>
  );
};
