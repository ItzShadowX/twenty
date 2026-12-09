import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState } from 'react';
import { doNotTranslate } from 'twenty-shared/i18n';
import {
  CommunicationChannelKind,
  ConnectedAccountProvider,
  SettingsPath,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { IconRefresh } from 'twenty-ui/icon';
import { useDebouncedCallback } from 'use-debounce';

import { CampaignVariablePicker } from '@/activities/emails/components/CampaignVariablePicker';
import { useCampaignIdForCurrentWorkflow } from '@/activities/emails/sequence/hooks/useCampaignIdForCurrentWorkflow';
import { FormSingleRecordPicker } from '@/object-record/record-field/ui/form-types/components/FormSingleRecordPicker';
import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { useCommunicationRotationGroups } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroups';
import { CampaignStepDelaySection } from '@/side-panel/pages/campaign-sequence/components/CampaignStepDelaySection';
import { Select } from '@/ui/input/components/Select';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';
import { type WorkflowSendLinkedInConnectionAction } from '@/workflow/types/Workflow';
import { WorkflowStepBody } from '@/workflow/workflow-steps/components/WorkflowStepBody';
import { WorkflowStepFooter } from '@/workflow/workflow-steps/components/WorkflowStepFooter';
import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';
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

const ROTATION_GROUP_VALUE_PREFIX = doNotTranslate('ROTATION_GROUP:');

export const WorkflowEditActionSendLinkedInConnection = ({
  action,
  actionOptions,
}: WorkflowEditActionSendLinkedInConnectionProps) => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { closeSidePanelMenu } = useSidePanelMenu();
  const { isCampaignWorkflow } = useCampaignIdForCurrentWorkflow();
  const { channels: allChannels } = useMyMessageChannels();
  const { rotationGroups: linkedInRotationGroups } =
    useCommunicationRotationGroups(CommunicationChannelKind.LINKEDIN);
  const channels = useMemo(
    () =>
      allChannels.filter(
        (channel) =>
          channel.connectedAccount?.provider ===
          ConnectedAccountProvider.LINKEDIN,
      ),
    [allChannels],
  );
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
      | 'note'
      | 'ifAlreadyConnected',
    value: string,
  ) => {
    updateFormData({ ...formData, [fieldName]: value });
  };

  const selectedSenderValue =
    isDefined(formData.rotationGroupId) && formData.rotationGroupId.length > 0
      ? `${ROTATION_GROUP_VALUE_PREFIX}${formData.rotationGroupId}`
      : formData.messageChannelId;

  const handleSenderChange = (value: string) => {
    if (value.startsWith(ROTATION_GROUP_VALUE_PREFIX)) {
      updateFormData({
        ...formData,
        messageChannelId: '',
        rotationGroupId: value.slice(ROTATION_GROUP_VALUE_PREFIX.length),
      });

      return;
    }

    updateFormData({
      ...formData,
      messageChannelId: value,
      rotationGroupId: null,
    });
  };

  const channelOptions = useMemo(() => {
    const rotationOptions = linkedInRotationGroups.map((group) => ({
      label: `${group.name} (${t`Rotation`} · ${group.activeMemberCount}/${group.totalMemberCount})`,
      value: `${ROTATION_GROUP_VALUE_PREFIX}${group.id}`,
      Icon: IconRefresh,
    }));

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

    const allOptions = [...rotationOptions, ...linkedInChannels];

    const emptyOption = {
      label:
        allOptions.length > 0
          ? t`Select a LinkedIn account or rotation group`
          : t`No LinkedIn account connected`,
      value: '',
    };

    if (
      isDefined(selectedSenderValue) &&
      selectedSenderValue.length > 0 &&
      !allOptions.some((option) => option.value === selectedSenderValue)
    ) {
      return [
        emptyOption,
        ...allOptions,
        { label: selectedSenderValue, value: selectedSenderValue },
      ];
    }

    return [emptyOption, ...allOptions];
  }, [channels, linkedInRotationGroups, selectedSenderValue, t]);

  const noteText = formData.note ?? '';
  const hasVariablesInNote = noteText.includes('{{');
  const noteHint =
    !hasVariablesInNote && noteText.length > 300
      ? t`Static note exceeds LinkedIn's 300-character limit (${noteText.length}/300)`
      : `${noteText.length}/300`;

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
          dropdownId={`workflow-send-linkedin-connection-channel-${action.id}`}
          label={t`LinkedIn Account`}
          fullWidth
          disabled={actionOptions.readonly}
          value={selectedSenderValue}
          options={channelOptions}
          onChange={handleSenderChange}
          callToActionButton={{
            onClick: () => {
              closeSidePanelMenu();
              navigateSettings(SettingsPath.NewCommunicationRotationGroup, {
                channelKind: CommunicationChannelKind.LINKEDIN,
              });
            },
            Icon: IconRefresh,
            text: t`New rotation group`,
          }}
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
              testId="workflow-edit-action-send-linkedin-connection-recipient"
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
          label={t`Connection Note (optional, ${noteHint})`}
          placeholder={t`Add an optional note with your invitation (supports {{variables}})`}
          multiline
          readonly={actionOptions.readonly}
          defaultValue={formData.note}
          onChange={(value) => handleFieldChange('note', value)}
          VariablePicker={variablePicker}
          enableTemplateVariableFallback={isCampaignWorkflow}
        />
        {isCampaignWorkflow && (
          <Select
            dropdownId={`campaign-linkedin-connection-already-${action.id}`}
            label={t`If already connected`}
            fullWidth
            disabled={actionOptions.readonly}
            value={formData.ifAlreadyConnected ?? 'SKIP_TO_NEXT'}
            options={[
              { label: t`Skip to next step`, value: 'SKIP_TO_NEXT' },
              { label: t`Continue`, value: 'CONTINUE' },
            ]}
            onChange={(value) => handleFieldChange('ifAlreadyConnected', value)}
          />
        )}
      </WorkflowStepBody>
      {!actionOptions.readonly && <WorkflowStepFooter stepId={action.id} />}
    </>
  );
};
