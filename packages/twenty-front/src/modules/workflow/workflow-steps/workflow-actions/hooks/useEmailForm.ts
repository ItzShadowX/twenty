import { useState } from 'react';
import { serializePlainTextAsAdvancedTextEditorDocument } from '@/advanced-text-editor/utils/serializePlainTextAsAdvancedTextEditorDocument';
import { type EmailFormData } from '@/workflow/types/EmailFormData';
import { type WorkflowEmailAction } from '@/workflow/types/WorkflowEmailAction';
import { type JsonValue } from 'type-fest';
import { useDebouncedCallback } from 'use-debounce';

type UseEmailFormParams = {
  action: WorkflowEmailAction;
  onActionUpdate?: (action: WorkflowEmailAction) => void;
  readonly: boolean;
};

export const useEmailForm = ({
  action,
  onActionUpdate,
  readonly,
}: UseEmailFormParams) => {
  const [formData, setFormData] = useState<EmailFormData>(() => {
    const inputRecipients = action.settings.input.recipients;

    return {
      connectedAccountId: action.settings.input.connectedAccountId,
      rotationGroupId: action.settings.input.rotationGroupId ?? null,
      fromHandle: action.settings.input.fromHandle ?? '',
      recipients: {
        to: inputRecipients?.to ?? '',
        cc: inputRecipients?.cc ?? '',
        bcc: inputRecipients?.bcc ?? '',
      },
      subject: action.settings.input.subject ?? '',
      body:
        action.settings.input.body ??
        serializePlainTextAsAdvancedTextEditorDocument(''),
      files: action.settings.input.files ?? [],
      inReplyTo: action.settings.input.inReplyTo ?? '',
      senderType: action.settings.input.senderType,
      fromAddress: action.settings.input.fromAddress ?? null,
      unsubscribeTopicId: action.settings.input.unsubscribeTopicId ?? null,
      replyToPreviousStepId:
        action.settings.input.replyToPreviousStepId ?? null,
      trackOpens: action.settings.input.trackOpens ?? true,
      trackClicks: action.settings.input.trackClicks ?? true,
    };
  });

  const saveAction = useDebouncedCallback((formData: EmailFormData) => {
    if (readonly) {
      return;
    }

    onActionUpdate?.({
      ...action,
      settings: {
        ...action.settings,
        input: {
          connectedAccountId: formData.connectedAccountId,
          ...(formData.rotationGroupId !== undefined
            ? { rotationGroupId: formData.rotationGroupId }
            : {}),
          fromHandle: formData.fromHandle,
          recipients: formData.recipients,
          subject: formData.subject,
          body: formData.body,
          files: formData.files,
          inReplyTo: formData.inReplyTo,
          ...(formData.senderType !== undefined
            ? { senderType: formData.senderType }
            : {}),
          ...(formData.fromAddress !== undefined
            ? { fromAddress: formData.fromAddress }
            : {}),
          ...(formData.unsubscribeTopicId !== undefined
            ? { unsubscribeTopicId: formData.unsubscribeTopicId }
            : {}),
          ...(formData.replyToPreviousStepId !== undefined
            ? { replyToPreviousStepId: formData.replyToPreviousStepId }
            : {}),
          ...(formData.trackOpens !== undefined
            ? { trackOpens: formData.trackOpens }
            : {}),
          ...(formData.trackClicks !== undefined
            ? { trackClicks: formData.trackClicks }
            : {}),
        },
      },
    });
  }, 1_000);

  const applyFormData = (newFormData: EmailFormData) => {
    setFormData(newFormData);
    saveAction(newFormData);
  };

  const handleFieldsChange = (updatedFields: Partial<EmailFormData>) => {
    applyFormData({ ...formData, ...updatedFields });
  };

  const handleFieldChange = (
    fieldName: keyof EmailFormData,
    updatedValue: JsonValue,
  ) => {
    applyFormData({ ...formData, [fieldName]: updatedValue });
  };

  return {
    formData,
    handleFieldChange,
    handleFieldsChange,
    saveAction,
  };
};
