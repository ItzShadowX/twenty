import { useMutation } from '@apollo/client/react';
import { useLingui } from '@lingui/react/macro';
import { useCallback } from 'react';
import {
  type CampaignEnrollmentMode,
  type CampaignSendingSchedule,
  type CampaignSequenceDefinition,
  MessageCampaignStatus,
} from 'twenty-shared/types';
import { useToast } from 'twenty-ui/components/feedback';

import {
  CANCEL_MESSAGE_CAMPAIGN_SEQUENCE,
  ENSURE_MESSAGE_CAMPAIGN_WORKFLOW,
  LAUNCH_MESSAGE_CAMPAIGN_SEQUENCE,
  PAUSE_MESSAGE_CAMPAIGN_SEQUENCE,
  RESUME_MESSAGE_CAMPAIGN_SEQUENCE,
  SAVE_MESSAGE_CAMPAIGN_SEQUENCE,
  SET_MESSAGE_CAMPAIGN_ENROLLMENT_MODE,
} from '@/activities/emails/sequence/graphql/campaignSequenceOperations';
import { getToastOptionsFromError } from '@/error-handler/utils/getToastOptionsFromError';
import { useUpsertRecordsInStore } from '@/object-record/record-store/hooks/useUpsertRecordsInStore';

type ActionOutput = {
  campaignId: string;
  status: MessageCampaignStatus;
  enrolledCount?: number;
};

export const useCampaignSequenceActions = () => {
  const { t } = useLingui();
  const { enqueueToast } = useToast();
  const { upsertRecordsInStore } = useUpsertRecordsInStore();

  const [ensureWorkflowMutation, { loading: isEnsuringWorkflow }] =
    useMutation<{
      ensureMessageCampaignWorkflow: {
        coreWorkflowId: string;
        coreWorkflowVersionId: string;
      };
    }>(ENSURE_MESSAGE_CAMPAIGN_WORKFLOW);
  const [saveMutation, { loading: isSaving }] = useMutation<{
    saveMessageCampaignSequence: ActionOutput;
  }>(SAVE_MESSAGE_CAMPAIGN_SEQUENCE, {
    refetchQueries: ['MessageCampaignLaunchCheck'],
  });
  const [launchMutation, { loading: isLaunching }] = useMutation<{
    launchMessageCampaignSequence: ActionOutput;
  }>(LAUNCH_MESSAGE_CAMPAIGN_SEQUENCE);
  const [pauseMutation, { loading: isPausing }] = useMutation<{
    pauseMessageCampaignSequence: ActionOutput;
  }>(PAUSE_MESSAGE_CAMPAIGN_SEQUENCE);
  const [resumeMutation, { loading: isResuming }] = useMutation<{
    resumeMessageCampaignSequence: ActionOutput;
  }>(RESUME_MESSAGE_CAMPAIGN_SEQUENCE);
  const [cancelMutation, { loading: isCanceling }] = useMutation<{
    cancelMessageCampaignSequence: ActionOutput;
  }>(CANCEL_MESSAGE_CAMPAIGN_SEQUENCE);
  const [setEnrollmentModeMutation, { loading: isSettingEnrollmentMode }] =
    useMutation<{
      setMessageCampaignEnrollmentMode: {
        campaignId: string;
        enrollmentMode: CampaignEnrollmentMode;
      };
    }>(SET_MESSAGE_CAMPAIGN_ENROLLMENT_MODE, {
      refetchQueries: ['MessageCampaignLaunchCheck'],
    });

  const ensureCampaignWorkflow = useCallback(
    async (
      campaignId: string,
    ): Promise<{
      coreWorkflowId: string;
      coreWorkflowVersionId: string;
    } | null> => {
      try {
        const result = await ensureWorkflowMutation({
          variables: { input: { campaignId } },
        });

        const output = result.data?.ensureMessageCampaignWorkflow ?? null;

        if (output) {
          upsertRecordsInStore({
            partialRecords: [
              {
                __typename: 'MessageCampaign',
                id: campaignId,
                mode: 'SEQUENCE',
                coreWorkflowId: output.coreWorkflowId,
              },
            ],
          });
        }

        return output;
      } catch (error) {
        enqueueToast(getToastOptionsFromError({ error }));

        return null;
      }
    },
    [enqueueToast, ensureWorkflowMutation, upsertRecordsInStore],
  );

  const saveSequence = async ({
    campaignId,
    sequenceDefinition,
    sendingSchedule,
    silent = false,
  }: {
    campaignId: string;
    sequenceDefinition?: CampaignSequenceDefinition | null;
    sendingSchedule?: CampaignSendingSchedule | null;
    silent?: boolean;
  }): Promise<boolean> => {
    try {
      await saveMutation({
        variables: {
          input: {
            campaignId,
            ...(sequenceDefinition !== undefined ? { sequenceDefinition } : {}),
            ...(sendingSchedule !== undefined ? { sendingSchedule } : {}),
          },
        },
      });

      upsertRecordsInStore({
        partialRecords: [
          {
            __typename: 'MessageCampaign',
            id: campaignId,
            mode: 'SEQUENCE',
            ...(sequenceDefinition !== undefined ? { sequenceDefinition } : {}),
            ...(sendingSchedule !== undefined ? { sendingSchedule } : {}),
          },
        ],
      });

      if (!silent) {
        enqueueToast({
          status: 'success',
          children: t`Campaign settings saved`,
        });
      }

      return true;
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));

      return false;
    }
  };

  const launchSequence = async ({
    campaignId,
    scheduledAt,
  }: {
    campaignId: string;
    scheduledAt?: string;
  }): Promise<boolean> => {
    try {
      const result = await launchMutation({
        variables: { input: { campaignId, scheduledAt } },
      });

      const output = result.data?.launchMessageCampaignSequence;

      if (!output) {
        return false;
      }

      upsertRecordsInStore({
        partialRecords: [
          {
            __typename: 'MessageCampaign',
            id: campaignId,
            status: output.status,
            scheduledAt: scheduledAt ?? null,
          },
        ],
      });

      enqueueToast({
        status: 'success',
        children:
          output.status === MessageCampaignStatus.SCHEDULED
            ? t`Campaign sequence scheduled`
            : t`Campaign sequence launched`,
      });

      return true;
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));

      return false;
    }
  };

  const pauseSequence = async (campaignId: string): Promise<boolean> => {
    try {
      await pauseMutation({ variables: { input: { campaignId } } });

      upsertRecordsInStore({
        partialRecords: [
          {
            __typename: 'MessageCampaign',
            id: campaignId,
            status: MessageCampaignStatus.PAUSED,
          },
        ],
      });

      enqueueToast({ status: 'success', children: t`Campaign paused` });

      return true;
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));

      return false;
    }
  };

  const resumeSequence = async (campaignId: string): Promise<boolean> => {
    try {
      await resumeMutation({ variables: { input: { campaignId } } });

      upsertRecordsInStore({
        partialRecords: [
          {
            __typename: 'MessageCampaign',
            id: campaignId,
            status: MessageCampaignStatus.ACTIVE,
          },
        ],
      });

      enqueueToast({ status: 'success', children: t`Campaign resumed` });

      return true;
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));

      return false;
    }
  };

  const cancelSequence = async (campaignId: string): Promise<boolean> => {
    try {
      const result = await cancelMutation({
        variables: { input: { campaignId } },
      });
      const nextStatus =
        result.data?.cancelMessageCampaignSequence?.status ??
        MessageCampaignStatus.CANCELED;

      upsertRecordsInStore({
        partialRecords: [
          {
            __typename: 'MessageCampaign',
            id: campaignId,
            status: nextStatus,
          },
        ],
      });

      enqueueToast({ status: 'success', children: t`Campaign canceled` });

      return true;
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));

      return false;
    }
  };

  const setEnrollmentMode = async ({
    campaignId,
    enrollmentMode,
  }: {
    campaignId: string;
    enrollmentMode: CampaignEnrollmentMode;
  }): Promise<boolean> => {
    try {
      await setEnrollmentModeMutation({
        variables: { input: { campaignId, enrollmentMode } },
      });

      upsertRecordsInStore({
        partialRecords: [
          {
            __typename: 'MessageCampaign',
            id: campaignId,
            enrollmentMode,
          },
        ],
      });

      return true;
    } catch (error) {
      enqueueToast(getToastOptionsFromError({ error }));

      return false;
    }
  };

  return {
    ensureCampaignWorkflow,
    setEnrollmentMode,
    isSettingEnrollmentMode,
    saveSequence,
    launchSequence,
    pauseSequence,
    resumeSequence,
    cancelSequence,
    isEnsuringWorkflow,
    isSaving,
    isLaunching,
    isPausing,
    isResuming,
    isCanceling,
  };
};
