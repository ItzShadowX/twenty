import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState } from 'react';
import { StandardObjectNameSingular } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { useDebouncedCallback } from 'use-debounce';

import { FormSingleRecordPicker } from '@/object-record/record-field/ui/form-types/components/FormSingleRecordPicker';
import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { useLinkedInChannels } from '@/settings/accounts/hooks/useLinkedInChannels';
import { Select } from '@/ui/input/components/Select';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';
import { type WorkflowSendLinkedInConnectionAction } from '@/workflow/types/Workflow';
import { WorkflowStepBody } from '@/workflow/workflow-steps/components/WorkflowStepBody';
import { WorkflowStepFooter } from '@/workflow/workflow-steps/components/WorkflowStepFooter';
import { WorkflowVariablePicker } from '@/workflow/workflow-variables/components/WorkflowVariablePicker';

type SendLinkedInConnectionFormData =
  WorkflowSendLinkedInConnectionAction['settings']['input'];

type WorkflowEditActionSendLinkedInConnectionProps = {
  action: WorkflowSendLinkedInConnectionAction;
  actionOptions:
    | {
        readonly: true;
      }
    | {
        readonly?: false;
        onActionUpdate: (action: WorkflowSendLinkedInConnectionAction) => void;
      };
};

export const WorkflowEditActionSendLinkedInConnection = ({
  action,
  actionOptions,
}: WorkflowEditActionSendLinkedInConnectionProps) => {
  const { t } = useLingui();
  const { channels } = useLinkedInChannels();
  const [formData, setFormData] = useState<SendLinkedInConnectionFormData>(
    action.settings.input,
  );

  const saveAction = useDebouncedCallback(
    (nextFormData: SendLinkedInConnectionFormData) => {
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

  const updateFormData = (nextFormData: SendLinkedInConnectionFormData) => {
    setFormData(nextFormData);
    saveAction(nextFormData);
  };

  const handleFieldChange = (
    fieldName:
      | 'messageChannelId'
      | 'recipientPersonId'
      | 'recipientLinkedInUrl'
      | 'note',
    value: string,
  ) => {
    updateFormData({ ...formData, [fieldName]: value });
  };

  const channelOptions = useMemo(() => {
    const activeChannels = channels.map((channel) => ({
      label: channel.displayName
        ? `${channel.displayName} (${channel.handle})`
        : channel.handle,
      value: channel.id,
    }));

    const emptyOption = {
      label:
        activeChannels.length > 0
          ? t`Select a LinkedIn account`
          : t`No LinkedIn account connected`,
      value: '',
    };

    const selectedId = formData.messageChannelId;

    if (
      isDefined(selectedId) &&
      selectedId.length > 0 &&
      !activeChannels.some((option) => option.value === selectedId)
    ) {
      return [
        emptyOption,
        ...activeChannels,
        { label: selectedId, value: selectedId },
      ];
    }

    return [emptyOption, ...activeChannels];
  }, [channels, formData.messageChannelId, t]);

  return (
    <>
      <WorkflowStepBody>
        <Select
          dropdownId={`workflow-send-linkedin-connection-channel-${action.id}`}
          label={t`LinkedIn Account`}
          fullWidth
          disabled={actionOptions.readonly}
          value={formData.messageChannelId}
          options={channelOptions}
          onChange={(value) => handleFieldChange('messageChannelId', value)}
          dropdownSideOffset={4}
          dropdownWidth={GenericDropdownContentWidth.ExtraLarge}
        />
        <FormSingleRecordPicker
          label={t`Recipient (Person)`}
          objectNameSingulars={[StandardObjectNameSingular.Person]}
          defaultValue={formData.recipientPersonId}
          onChange={(personId) =>
            handleFieldChange('recipientPersonId', personId ?? '')
          }
          disabled={actionOptions.readonly}
          testId="workflow-edit-action-send-linkedin-connection-recipient"
          VariablePicker={WorkflowVariablePicker}
        />
        <FormTextFieldInput
          label={t`Or LinkedIn Profile URL`}
          placeholder={t`https://www.linkedin.com/in/...`}
          readonly={actionOptions.readonly}
          defaultValue={formData.recipientLinkedInUrl}
          onChange={(value) => handleFieldChange('recipientLinkedInUrl', value)}
          VariablePicker={WorkflowVariablePicker}
        />
        <FormTextFieldInput
          label={t`Connection Note (optional, max 300 chars)`}
          placeholder={t`Add an optional note with your invitation (supports {{variables}})`}
          multiline
          readonly={actionOptions.readonly}
          defaultValue={formData.note}
          onChange={(value) => handleFieldChange('note', value)}
          VariablePicker={WorkflowVariablePicker}
        />
      </WorkflowStepBody>
      {!actionOptions.readonly && <WorkflowStepFooter stepId={action.id} />}
    </>
  );
};
