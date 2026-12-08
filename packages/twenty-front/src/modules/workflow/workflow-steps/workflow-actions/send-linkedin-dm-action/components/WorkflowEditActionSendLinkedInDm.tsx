import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState } from 'react';
import {
  ConnectedAccountProvider,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { useDebouncedCallback } from 'use-debounce';

import { CampaignVariablePicker } from '@/activities/emails/components/CampaignVariablePicker';
import { useCampaignIdForCurrentWorkflow } from '@/activities/emails/sequence/hooks/useCampaignIdForCurrentWorkflow';
import { FormSingleRecordPicker } from '@/object-record/record-field/ui/form-types/components/FormSingleRecordPicker';
import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { CampaignStepDelaySection } from '@/side-panel/pages/campaign-sequence/components/CampaignStepDelaySection';
import { Select } from '@/ui/input/components/Select';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';
import { type WorkflowSendLinkedInDmAction } from '@/workflow/types/Workflow';
import { WorkflowStepBody } from '@/workflow/workflow-steps/components/WorkflowStepBody';
import { WorkflowStepFooter } from '@/workflow/workflow-steps/components/WorkflowStepFooter';
import { WorkflowVariablePicker } from '@/workflow/workflow-variables/components/WorkflowVariablePicker';

type SendLinkedInDmFormData = WorkflowSendLinkedInDmAction['settings']['input'];

type WorkflowEditActionSendLinkedInDmProps = {
  action: WorkflowSendLinkedInDmAction;
  actionOptions:
    | {
        readonly: true;
      }
    | {
        readonly?: false;
        onActionUpdate: (action: WorkflowSendLinkedInDmAction) => void;
      };
};

export const WorkflowEditActionSendLinkedInDm = ({
  action,
  actionOptions,
}: WorkflowEditActionSendLinkedInDmProps) => {
  const { t } = useLingui();
  const { isCampaignWorkflow } = useCampaignIdForCurrentWorkflow();
  const { channels: allChannels } = useMyMessageChannels();
  const channels = useMemo(
    () =>
      allChannels.filter(
        (channel) =>
          channel.connectedAccount?.provider ===
          ConnectedAccountProvider.LINKEDIN,
      ),
    [allChannels],
  );
  const [formData, setFormData] = useState<SendLinkedInDmFormData>(
    action.settings.input,
  );

  const saveAction = useDebouncedCallback(
    (nextFormData: SendLinkedInDmFormData) => {
      if (actionOptions.readonly) {
        return;
      }

      actionOptions.onActionUpdate({
        ...action,
        settings: {
          ...action.settings,
          input: nextFormData,
        },
      });
    },
    1_000,
  );

  useEffect(() => {
    return () => {
      saveAction.flush();
    };
  }, [saveAction]);

  const updateFormData = (nextFormData: SendLinkedInDmFormData) => {
    setFormData(nextFormData);
    saveAction(nextFormData);
  };

  const handleFieldChange = (
    fieldName:
      | 'messageChannelId'
      | 'recipientPersonId'
      | 'recipientLinkedInUrl'
      | 'message'
      | 'ifNotConnected',
    value: string,
  ) => {
    updateFormData({ ...formData, [fieldName]: value });
  };

  const channelOptions = useMemo(() => {
    const linkedInChannels = channels.map((channel) => {
      const handle = channel.connectedAccount?.handle ?? channel.handle;
      const baseLabel = channel.displayName
        ? `${channel.displayName} (${handle})`
        : handle;

      return {
        label: channel.isSyncEnabled
          ? baseLabel
          : `${baseLabel} (${t`Paused`})`,
        value: channel.id,
      };
    });

    const emptyOption = {
      label:
        linkedInChannels.length > 0
          ? t`Select a LinkedIn account`
          : t`No LinkedIn account connected`,
      value: '',
    };

    const selectedId = formData.messageChannelId;

    if (
      isDefined(selectedId) &&
      selectedId.length > 0 &&
      !linkedInChannels.some((option) => option.value === selectedId)
    ) {
      return [
        emptyOption,
        ...linkedInChannels,
        { label: selectedId, value: selectedId },
      ];
    }

    return [emptyOption, ...linkedInChannels];
  }, [channels, formData.messageChannelId, t]);

  const variablePicker = isCampaignWorkflow
    ? CampaignVariablePicker
    : WorkflowVariablePicker;

  return (
    <>
      <WorkflowStepBody>
        {isCampaignWorkflow && (
          <CampaignStepDelaySection
            delayBefore={action.settings.delayBefore ?? { mode: 'IMMEDIATE' }}
            readonly={actionOptions.readonly ?? false}
            onChange={(delayBefore) => {
              if (actionOptions.readonly) {
                return;
              }

              actionOptions.onActionUpdate({
                ...action,
                settings: {
                  ...action.settings,
                  delayBefore,
                },
              });
            }}
          />
        )}
        <Select
          dropdownId={`workflow-send-linkedin-dm-channel-${action.id}`}
          label={t`LinkedIn Account`}
          fullWidth
          disabled={actionOptions.readonly}
          value={formData.messageChannelId}
          options={channelOptions}
          onChange={(value) => handleFieldChange('messageChannelId', value)}
          dropdownSideOffset={4}
          dropdownWidth={GenericDropdownContentWidth.ExtraLarge}
        />
        {!isCampaignWorkflow && (
          <>
            <FormSingleRecordPicker
              label={t`Recipient (Person)`}
              objectNameSingulars={[StandardObjectNameSingular.Person]}
              defaultValue={formData.recipientPersonId}
              onChange={(personId) =>
                handleFieldChange('recipientPersonId', personId ?? '')
              }
              disabled={actionOptions.readonly}
              testId="workflow-edit-action-send-linkedin-dm-recipient"
              VariablePicker={WorkflowVariablePicker}
            />
            <FormTextFieldInput
              label={t`Or LinkedIn Profile URL`}
              placeholder={t`https://www.linkedin.com/in/...`}
              readonly={actionOptions.readonly}
              defaultValue={formData.recipientLinkedInUrl}
              onChange={(value) =>
                handleFieldChange('recipientLinkedInUrl', value)
              }
              VariablePicker={WorkflowVariablePicker}
            />
          </>
        )}
        <FormTextFieldInput
          label={t`Message`}
          placeholder={t`Write your LinkedIn DM (supports {{variables}})`}
          multiline
          readonly={actionOptions.readonly}
          defaultValue={formData.message}
          onChange={(value) => handleFieldChange('message', value)}
          VariablePicker={variablePicker}
          enableTemplateVariableFallback={isCampaignWorkflow}
        />
        {isCampaignWorkflow && (
          <Select
            dropdownId={`campaign-linkedin-dm-not-connected-${action.id}`}
            label={t`If not connected`}
            fullWidth
            disabled={actionOptions.readonly}
            value={formData.ifNotConnected ?? 'SKIP_STEP'}
            options={[
              { label: t`Skip step`, value: 'SKIP_STEP' },
              { label: t`Fail step`, value: 'FAIL_STEP' },
            ]}
            onChange={(value) => handleFieldChange('ifNotConnected', value)}
          />
        )}
      </WorkflowStepBody>
      {!actionOptions.readonly && <WorkflowStepFooter stepId={action.id} />}
    </>
  );
};
