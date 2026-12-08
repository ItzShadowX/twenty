import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useStore } from 'jotai';
import { useEffect, useState } from 'react';
import { MessageCampaignStatus } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import {
  IconClock,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStop,
  IconSend,
} from 'twenty-ui/icon';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { useCampaignSequenceActions } from '@/activities/emails/sequence/hooks/useCampaignSequenceActions';
import { useOpenCampaignSequenceSidePanels } from '@/activities/emails/sequence/hooks/useOpenCampaignSequenceSidePanels';
import { campaignIdByCoreWorkflowIdFamilyState } from '@/activities/emails/sequence/states/campaignIdByCoreWorkflowIdFamilyState';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { CoreWorkflowEditor } from '@/object-core/workflows/components/CoreWorkflowEditor';

const StyledShell = styled.div`
  background: ${themeCssVariables.background.primary};
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 520px;
  position: relative;
  width: 100%;
`;

const StyledToolbar = styled.div`
  align-items: center;
  background: ${themeCssVariables.background.primary};
  border-bottom: 1px solid ${themeCssVariables.border.color.medium};
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledToolbarGroup = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledEditorContainer = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  position: relative;
  width: 100%;
`;

const StyledLoadingContainer = styled.div`
  align-items: center;
  display: flex;
  flex: 1;
  justify-content: center;
  padding: ${themeCssVariables.spacing[6]};
`;

const STATUS_TAG_COLORS: Record<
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

export const CampaignWorkflowShell = ({
  campaign,
}: {
  campaign: MessageCampaign;
}) => {
  const { t } = useLingui();
  const store = useStore();
  const { openScheduleSettings } = useOpenCampaignSequenceSidePanels();
  const {
    ensureCampaignWorkflow,
    launchSequence,
    pauseSequence,
    resumeSequence,
    cancelSequence,
    isLaunching,
    isPausing,
    isResuming,
    isCanceling,
  } = useCampaignSequenceActions();

  const [workflowRef, setWorkflowRef] = useState<{
    coreWorkflowId: string;
    coreWorkflowVersionId: string;
  } | null>(null);
  const [failedToLoad, setFailedToLoad] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    setFailedToLoad(false);

    const provision = async () => {
      const result = await ensureCampaignWorkflow(campaign.id);

      if (isCancelled) {
        return;
      }

      if (!isDefined(result)) {
        setFailedToLoad(true);

        return;
      }

      store.set(
        campaignIdByCoreWorkflowIdFamilyState.atomFamily(result.coreWorkflowId),
        campaign.id,
      );
      setWorkflowRef(result);
    };

    void provision();

    return () => {
      isCancelled = true;
    };
  }, [campaign.id, ensureCampaignWorkflow, store]);

  const isEditable =
    campaign.status === MessageCampaignStatus.DRAFT ||
    campaign.status === MessageCampaignStatus.PAUSED;

  const isActive = campaign.status === MessageCampaignStatus.ACTIVE;
  const isPaused = campaign.status === MessageCampaignStatus.PAUSED;
  const isDraft = campaign.status === MessageCampaignStatus.DRAFT;
  const isScheduled = campaign.status === MessageCampaignStatus.SCHEDULED;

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

  const enrolledCount = campaign.enrolledCount ?? 0;
  const repliedCount = campaign.repliedCount ?? 0;

  return (
    <StyledShell>
      <StyledToolbar>
        <StyledToolbarGroup>
          <Tag color={STATUS_TAG_COLORS[campaign.status] ?? 'gray'}>
            {statusLabels[campaign.status]}
          </Tag>
          {enrolledCount > 0 && (
            <Text size="sm" color="secondary">
              {t`${enrolledCount} enrolled · ${repliedCount} replied`}
            </Text>
          )}
        </StyledToolbarGroup>

        <StyledToolbarGroup>
          <Button
            size="sm"
            variant="outline"
            startIcon={<IconClock size={14} />}
            onClick={() => openScheduleSettings(campaign.id)}
          >
            {t`Audience & Schedule`}
          </Button>

          {isDraft && (
            <Button
              size="sm"
              variant="solid"
              color="accent"
              startIcon={<IconSend size={14} />}
              disabled={isLaunching || !isDefined(workflowRef)}
              onClick={() => {
                void launchSequence({ campaignId: campaign.id });
              }}
            >
              {t`Launch`}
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

          {(isScheduled || isActive || isPaused) && (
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
        </StyledToolbarGroup>
      </StyledToolbar>

      <StyledEditorContainer>
        {isDefined(workflowRef) ? (
          <CoreWorkflowEditor
            coreWorkflowId={workflowRef.coreWorkflowId}
            coreWorkflowVersionId={workflowRef.coreWorkflowVersionId}
            readonly={!isEditable}
          />
        ) : (
          <StyledLoadingContainer>
            <Text size="sm" color="secondary">
              {failedToLoad
                ? t`Could not load campaign workflow.`
                : t`Loading campaign workflow...`}
            </Text>
          </StyledLoadingContainer>
        )}
      </StyledEditorContainer>
    </StyledShell>
  );
};
