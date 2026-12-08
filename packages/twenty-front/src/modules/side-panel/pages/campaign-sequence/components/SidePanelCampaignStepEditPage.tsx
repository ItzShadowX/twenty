import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';
import {
  type CampaignConditionBranch,
  type CampaignConditionPredicate,
  type CampaignStep,
  ConnectedAccountProvider,
  MessageCampaignStatus,
  MessageChannelType,
  StandardObjectNameSingular,
} from 'twenty-shared/types';
import { getCampaignStepAncestors, isDefined } from 'twenty-shared/utils';
import {
  IconBrandLinkedin,
  IconMail,
  IconPlus,
  IconTrash,
} from 'twenty-ui/icon';
import { Button, Checkbox, Field, type SelectOption } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';
import { v4 } from 'uuid';

import { filterConnectedAccountsAbleToSendEmail } from '@/accounts/utils/filterConnectedAccountsAbleToSendEmail';
import { CampaignVariablePicker } from '@/activities/emails/components/CampaignVariablePicker';
import { CAMPAIGN_BODY_EDITOR_PROFILE } from '@/activities/emails/editor/constants/CampaignBodyEditorProfile';
import { useUnsubscribeTopics } from '@/activities/emails/hooks/useUnsubscribeTopics';
import { useCampaignSequenceActions } from '@/activities/emails/sequence/hooks/useCampaignSequenceActions';
import {
  deleteStepFromSequence,
  resolveCampaignSequence,
  updateStepInSequence,
} from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';
import { EmailEditorCanvas } from '@/activities/emails/editor/components/EmailEditorCanvas';
import { FormAdvancedTextFieldInput } from '@/advanced-text-editor/components/FormAdvancedTextFieldInput';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';
import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { useMyConnectedAccounts } from '@/settings/accounts/hooks/useMyConnectedAccounts';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { CampaignStepDelaySection } from '@/side-panel/pages/campaign-sequence/components/CampaignStepDelaySection';
import { campaignSequenceSidePanelComponentState } from '@/side-panel/pages/campaign-sequence/states/campaignSequenceSidePanelComponentState';
import { FormFieldInputContainer } from '@/ui/input/components/FormFieldInputContainer';
import { Select } from '@/ui/input/components/Select';
import { SidePanelFooter } from '@/ui/layout/side-panel/components/SidePanelFooter';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';

const StyledContainer = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const StyledContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[4]};
  overflow-y: auto;
  padding: ${themeCssVariables.spacing[4]} ${themeCssVariables.spacing[3]};
`;

const StyledCheckboxRow = styled.label`
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledBranchCard = styled.div`
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledBranchHeader = styled.div`
  align-items: center;
  display: flex;
  justify-content: space-between;
`;

const encodeEmailSenderValue = (
  senderType: 'EMAIL_GROUP' | 'CONNECTED_ACCOUNT',
  value: string,
) => `${senderType}:${value}`;

const decodeEmailSenderValue = (
  encoded: string,
): { senderType: 'EMAIL_GROUP' | 'CONNECTED_ACCOUNT'; value: string } => {
  if (encoded.startsWith('CONNECTED_ACCOUNT:')) {
    return {
      senderType: 'CONNECTED_ACCOUNT',
      value: encoded.slice('CONNECTED_ACCOUNT:'.length),
    };
  }

  return {
    senderType: 'EMAIL_GROUP',
    value: encoded.startsWith('EMAIL_GROUP:')
      ? encoded.slice('EMAIL_GROUP:'.length)
      : encoded,
  };
};

export const SidePanelCampaignStepEditPage = () => {
  const { t } = useLingui();
  const context = useAtomComponentStateValue(
    campaignSequenceSidePanelComponentState,
  );
  const { closeSidePanelMenu } = useSidePanelMenu();
  const { saveSequence, isSaving } = useCampaignSequenceActions();

  const { record: campaign } = useFindOneRecord<MessageCampaign>({
    objectNameSingular: StandardObjectNameSingular.MessageCampaign,
    objectRecordId: context?.campaignId ?? '',
    skip: !isDefined(context?.campaignId),
  });

  if (!isDefined(context?.stepId) || !isDefined(campaign)) {
    return null;
  }

  const sequence = resolveCampaignSequence(campaign);
  const initialStep = sequence.steps.find((step) => step.id === context.stepId);

  if (!isDefined(initialStep)) {
    return null;
  }

  return (
    <CampaignStepEditForm
      key={`${campaign.id}:${initialStep.id}`}
      campaign={campaign}
      initialStep={initialStep}
      isSaving={isSaving}
      onSave={async (updatedStep) => {
        const nextSequence = updateStepInSequence({
          sequence,
          updatedStep,
        });
        const ok = await saveSequence({
          campaignId: campaign.id,
          sequenceDefinition: nextSequence,
        });

        if (ok) {
          closeSidePanelMenu();
        }
      }}
      onDelete={async () => {
        const nextSequence = deleteStepFromSequence({
          sequence,
          stepId: initialStep.id,
        });
        const ok = await saveSequence({
          campaignId: campaign.id,
          sequenceDefinition: nextSequence,
        });

        if (ok) {
          closeSidePanelMenu();
        }
      }}
    />
  );
};

type CampaignStepEditFormProps = {
  campaign: MessageCampaign;
  initialStep: CampaignStep;
  isSaving: boolean;
  onSave: (step: CampaignStep) => Promise<void>;
  onDelete: () => Promise<void>;
};

const CampaignStepEditForm = ({
  campaign,
  initialStep,
  isSaving,
  onSave,
  onDelete,
}: CampaignStepEditFormProps) => {
  const { t } = useLingui();
  const [step, setStep] = useState<CampaignStep>(initialStep);
  const { channels } = useMyMessageChannels();
  const { accounts: connectedAccounts } = useMyConnectedAccounts();
  const { unsubscribeTopics } = useUnsubscribeTopics();

  const sequence = resolveCampaignSequence(campaign);
  const ancestors = getCampaignStepAncestors({ sequence, stepId: step.id });
  const ancestorEmailSteps = ancestors.filter(
    (ancestor) => ancestor.type === 'SEND_EMAIL',
  );
  const ancestorLinkedInConnectionSteps = ancestors.filter(
    (ancestor) => ancestor.type === 'SEND_LINKEDIN_CONNECTION',
  );

  const readonly =
    campaign.status !== MessageCampaignStatus.DRAFT &&
    campaign.status !== MessageCampaignStatus.PAUSED;

  const canDelete = !readonly && sequence.steps.length > 1;

  const emailSenderOptions: SelectOption<string>[] = [
    ...channels
      .filter(
        (channel) =>
          channel.type === MessageChannelType.EMAIL_GROUP &&
          isDefined(channel.connectedAccount?.handle),
      )
      .map((channel) => ({
        label: `${channel.connectedAccount!.handle} (${t`Domain`})`,
        value: encodeEmailSenderValue(
          'EMAIL_GROUP',
          channel.connectedAccount!.handle,
        ),
        Icon: IconMail,
      })),
    ...filterConnectedAccountsAbleToSendEmail(connectedAccounts).map(
      (account) => ({
        label: `${account.handle} (${t`Mailbox`})`,
        value: encodeEmailSenderValue('CONNECTED_ACCOUNT', account.id),
        Icon: IconMail,
      }),
    ),
  ];

  const linkedInChannelOptions: SelectOption<string>[] = channels
    .filter(
      (channel) =>
        channel.type === MessageChannelType.APP &&
        channel.connectedAccount?.provider === ConnectedAccountProvider.LINKEDIN,
    )
    .map((channel) => ({
      label: channel.displayName || channel.handle || t`LinkedIn`,
      value: channel.id,
      Icon: IconBrandLinkedin,
    }));

  const currentEmailSenderValue =
    step.type === 'SEND_EMAIL'
      ? step.settings.senderType === 'CONNECTED_ACCOUNT' &&
        isDefined(step.settings.connectedAccountId)
        ? encodeEmailSenderValue(
            'CONNECTED_ACCOUNT',
            step.settings.connectedAccountId,
          )
        : isDefined(step.settings.fromAddress)
          ? encodeEmailSenderValue('EMAIL_GROUP', step.settings.fromAddress)
          : ''
      : '';

  return (
    <StyledContainer>
      <StyledContent>
        <FormTextFieldInput
          label={t`Step name`}
          defaultValue={step.name}
          readonly={readonly}
          onChange={(value) => setStep({ ...step, name: value || step.name })}
        />

        <CampaignStepDelaySection
          delayBefore={step.delayBefore}
          readonly={readonly}
          onChange={(delayBefore) => setStep({ ...step, delayBefore })}
        />

        {step.type === 'SEND_EMAIL' && (
          <>
            <Select
              dropdownId="campaign-step-email-sender"
              label={t`From`}
              fullWidth
              disabled={readonly}
              value={currentEmailSenderValue}
              options={emailSenderOptions}
              emptyOption={{ label: t`Select sender`, value: '' }}
              onChange={(encoded) => {
                if (!encoded) {
                  return;
                }

                const { senderType, value } = decodeEmailSenderValue(encoded);

                setStep({
                  ...step,
                  settings: {
                    ...step.settings,
                    senderType,
                    fromAddress: senderType === 'EMAIL_GROUP' ? value : null,
                    connectedAccountId:
                      senderType === 'CONNECTED_ACCOUNT' ? value : null,
                  },
                });
              }}
            />

            {step.settings.senderType === 'EMAIL_GROUP' &&
              unsubscribeTopics.length > 0 && (
                <Select
                  dropdownId="campaign-step-unsubscribe-topic"
                  label={t`Unsubscribe topic`}
                  fullWidth
                  disabled={readonly}
                  value={step.settings.unsubscribeTopicId ?? ''}
                  options={unsubscribeTopics.map((topic) => ({
                    label: topic.name,
                    value: topic.id,
                  }))}
                  emptyOption={{ label: t`None`, value: '' }}
                  onChange={(value) =>
                    setStep({
                      ...step,
                      settings: {
                        ...step.settings,
                        unsubscribeTopicId: value || null,
                      },
                    })
                  }
                />
              )}

            {ancestorEmailSteps.length > 0 && (
              <Select
                dropdownId="campaign-step-reply-thread"
                label={t`Reply in thread of`}
                fullWidth
                disabled={readonly}
                value={step.settings.replyToPreviousStepId ?? ''}
                options={ancestorEmailSteps.map((ancestor) => ({
                  label: ancestor.name,
                  value: ancestor.id,
                }))}
                emptyOption={{ label: t`Start new thread`, value: '' }}
                onChange={(value) =>
                  setStep({
                    ...step,
                    settings: {
                      ...step.settings,
                      replyToPreviousStepId: value || null,
                    },
                  })
                }
              />
            )}

            <FormTextFieldInput
              label={t`Subject`}
              defaultValue={step.settings.subject}
              readonly={readonly}
              VariablePicker={CampaignVariablePicker}
              enableTemplateVariableFallback
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: { ...step.settings, subject: value ?? '' },
                })
              }
            />

            <FormAdvancedTextFieldInput
              label={t`Email body`}
              defaultValue={step.settings.bodyTemplate}
              readonly={readonly}
              profile={CAMPAIGN_BODY_EDITOR_PROFILE}
              EditorComponent={EmailEditorCanvas}
              VariablePicker={CampaignVariablePicker}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: { ...step.settings, bodyTemplate: value ?? '' },
                })
              }
            />

            <StyledCheckboxRow>
              <Checkbox
                checked={step.settings.trackOpens}
                disabled={readonly}
                onCheckedChange={(checked: boolean) =>
                  setStep({
                    ...step,
                    settings: {
                      ...step.settings,
                      trackOpens: checked,
                    },
                  })
                }
              />
              <Text size="sm" color="secondary">
                {t`Track email opens`}
              </Text>
            </StyledCheckboxRow>

            <StyledCheckboxRow>
              <Checkbox
                checked={step.settings.trackClicks}
                disabled={readonly}
                onCheckedChange={(checked: boolean) =>
                  setStep({
                    ...step,
                    settings: {
                      ...step.settings,
                      trackClicks: checked,
                    },
                  })
                }
              />
              <Text size="sm" color="secondary">
                {t`Track link clicks`}
              </Text>
            </StyledCheckboxRow>
          </>
        )}

        {step.type === 'SEND_LINKEDIN_CONNECTION' && (
          <>
            <Select
              dropdownId="campaign-step-li-conn-channel"
              label={t`LinkedIn account`}
              fullWidth
              disabled={readonly}
              value={step.settings.messageChannelId ?? ''}
              options={linkedInChannelOptions}
              emptyOption={{ label: t`Select LinkedIn account`, value: '' }}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: {
                    ...step.settings,
                    messageChannelId: value || null,
                  },
                })
              }
            />

            <FormTextFieldInput
              label={t`Connection note (optional, max 300 chars)`}
              defaultValue={step.settings.noteTemplate ?? ''}
              readonly={readonly}
              multiline
              VariablePicker={CampaignVariablePicker}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: { ...step.settings, noteTemplate: value ?? '' },
                })
              }
            />

            <Select
              dropdownId="campaign-step-li-already-connected"
              label={t`If already connected`}
              fullWidth
              disabled={readonly}
              value={step.settings.ifAlreadyConnected}
              options={[
                { label: t`Continue to next step`, value: 'CONTINUE' },
                { label: t`Skip step and continue`, value: 'SKIP_TO_NEXT' },
              ]}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: {
                    ...step.settings,
                    ifAlreadyConnected:
                      value === 'SKIP_TO_NEXT' ? 'SKIP_TO_NEXT' : 'CONTINUE',
                  },
                })
              }
            />
          </>
        )}

        {step.type === 'SEND_LINKEDIN_DM' && (
          <>
            <Select
              dropdownId="campaign-step-li-dm-channel"
              label={t`LinkedIn account`}
              fullWidth
              disabled={readonly}
              value={step.settings.messageChannelId ?? ''}
              options={linkedInChannelOptions}
              emptyOption={{ label: t`Select LinkedIn account`, value: '' }}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: {
                    ...step.settings,
                    messageChannelId: value || null,
                  },
                })
              }
            />

            <FormTextFieldInput
              label={t`Message`}
              defaultValue={step.settings.bodyTemplate}
              readonly={readonly}
              multiline
              VariablePicker={CampaignVariablePicker}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: { ...step.settings, bodyTemplate: value ?? '' },
                })
              }
            />

            <Select
              dropdownId="campaign-step-li-not-connected"
              label={t`If not connected yet`}
              fullWidth
              disabled={readonly}
              value={step.settings.ifNotConnected}
              options={[
                { label: t`Skip step`, value: 'SKIP_STEP' },
                { label: t`Mark step failed`, value: 'FAIL_STEP' },
              ]}
              onChange={(value) =>
                setStep({
                  ...step,
                  settings: {
                    ...step.settings,
                    ifNotConnected:
                      value === 'FAIL_STEP' ? 'FAIL_STEP' : 'SKIP_STEP',
                  },
                })
              }
            />
          </>
        )}

        {step.type === 'CONDITION' && (
          <FormFieldInputContainer>
            <Field.Label>{t`Branches`}</Field.Label>
            {step.settings.branches.map((branch, branchIndex) => {
              const isElse = branch.predicate.kind === 'ELSE';

              const updateBranch = (nextBranch: CampaignConditionBranch) => {
                setStep({
                  ...step,
                  settings: {
                    branches: step.settings.branches.map((item) =>
                      item.id === branch.id ? nextBranch : item,
                    ),
                  },
                });
              };

              return (
                <StyledBranchCard key={branch.id}>
                  <StyledBranchHeader>
                    <Text size="xs" weight="semibold" color="secondary">
                      {isElse ? t`ELSE` : t`IF #${branchIndex + 1}`}
                    </Text>
                    {!readonly && !isElse && step.settings.branches.length > 2 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        startIcon={<IconTrash />}
                        onClick={() =>
                          setStep({
                            ...step,
                            settings: {
                              branches: step.settings.branches.filter(
                                (item) => item.id !== branch.id,
                              ),
                            },
                          })
                        }
                      />
                    )}
                  </StyledBranchHeader>

                  <FormTextFieldInput
                    label={t`Branch label`}
                    defaultValue={branch.label}
                    readonly={readonly}
                    onChange={(value) =>
                      updateBranch({ ...branch, label: value || branch.label })
                    }
                  />

                  {!isElse && (
                    <>
                      <Select
                        dropdownId={`campaign-branch-kind-${branch.id}`}
                        label={t`Trigger condition`}
                        fullWidth
                        disabled={readonly}
                        value={branch.predicate.kind}
                        options={[
                          { label: t`Email opened`, value: 'EMAIL_OPENED' },
                          { label: t`Link clicked`, value: 'LINK_CLICKED' },
                          { label: t`Replied`, value: 'REPLIED' },
                          {
                            label: t`LinkedIn connection accepted`,
                            value: 'LINKEDIN_CONNECTION_ACCEPTED',
                          },
                          {
                            label: t`Has LinkedIn profile URL`,
                            value: 'HAS_LINKEDIN_PROFILE',
                          },
                        ]}
                        onChange={(kind) => {
                          let nextPredicate: CampaignConditionPredicate;

                          switch (kind) {
                            case 'LINK_CLICKED':
                              nextPredicate = {
                                kind: 'LINK_CLICKED',
                                targetStepId: ancestorEmailSteps[0]?.id ?? '',
                              };
                              break;
                            case 'REPLIED':
                              nextPredicate = {
                                kind: 'REPLIED',
                                channel: 'ANY',
                              };
                              break;
                            case 'LINKEDIN_CONNECTION_ACCEPTED':
                              nextPredicate = {
                                kind: 'LINKEDIN_CONNECTION_ACCEPTED',
                                targetStepId:
                                  ancestorLinkedInConnectionSteps[0]?.id ?? '',
                              };
                              break;
                            case 'HAS_LINKEDIN_PROFILE':
                              nextPredicate = { kind: 'HAS_LINKEDIN_PROFILE' };
                              break;
                            default:
                              nextPredicate = {
                                kind: 'EMAIL_OPENED',
                                targetStepId: ancestorEmailSteps[0]?.id ?? '',
                              };
                              break;
                          }

                          updateBranch({ ...branch, predicate: nextPredicate });
                        }}
                      />

                      {(branch.predicate.kind === 'EMAIL_OPENED' ||
                        branch.predicate.kind === 'LINK_CLICKED') && (
                        <Select
                          dropdownId={`campaign-branch-target-email-${branch.id}`}
                          label={t`Which email step`}
                          fullWidth
                          disabled={readonly}
                          value={branch.predicate.targetStepId}
                          options={ancestorEmailSteps.map((ancestor) => ({
                            label: ancestor.name,
                            value: ancestor.id,
                          }))}
                          emptyOption={{
                            label: t`Select email step`,
                            value: '',
                          }}
                          onChange={(targetStepId) =>
                            updateBranch({
                              ...branch,
                              predicate: {
                                ...branch.predicate,
                                targetStepId,
                              } as CampaignConditionPredicate,
                            })
                          }
                        />
                      )}

                      {branch.predicate.kind ===
                        'LINKEDIN_CONNECTION_ACCEPTED' && (
                        <Select
                          dropdownId={`campaign-branch-target-li-${branch.id}`}
                          label={t`Which LinkedIn connection step`}
                          fullWidth
                          disabled={readonly}
                          value={branch.predicate.targetStepId}
                          options={ancestorLinkedInConnectionSteps.map(
                            (ancestor) => ({
                              label: ancestor.name,
                              value: ancestor.id,
                            }),
                          )}
                          emptyOption={{
                            label: t`Select LinkedIn connection step`,
                            value: '',
                          }}
                          onChange={(targetStepId) =>
                            updateBranch({
                              ...branch,
                              predicate: {
                                kind: 'LINKEDIN_CONNECTION_ACCEPTED',
                                targetStepId,
                              },
                            })
                          }
                        />
                      )}
                    </>
                  )}
                </StyledBranchCard>
              );
            })}

            {!readonly && (
              <Button
                size="sm"
                variant="outline"
                startIcon={<IconPlus />}
                onClick={() => {
                  const elseIndex = step.settings.branches.length - 1;
                  const newBranch: CampaignConditionBranch = {
                    id: v4(),
                    label: t`Branch ${elseIndex + 1}`,
                    predicate: {
                      kind: 'EMAIL_OPENED',
                      targetStepId: ancestorEmailSteps[0]?.id ?? '',
                    },
                    nextStepIds: [],
                  };

                  const nextBranches = [...step.settings.branches];

                  nextBranches.splice(elseIndex, 0, newBranch);
                  setStep({
                    ...step,
                    settings: { branches: nextBranches },
                  });
                }}
              >
                {t`Add branch`}
              </Button>
            )}

            <Field.Description>
              {t`Apple Mail Privacy Protection opens are excluded by default; you can adjust this in Schedule & Settings.`}
            </Field.Description>
          </FormFieldInputContainer>
        )}
      </StyledContent>

      {!readonly && (
        <SidePanelFooter
          actions={[
            ...(canDelete
              ? [
                  <Button
                    key="delete"
                    size="sm"
                    variant="outline"
                    color="danger"
                    startIcon={<IconTrash />}
                    disabled={isSaving}
                    onClick={onDelete}
                  >
                    {t`Delete`}
                  </Button>,
                ]
              : []),
            <Button
              key="save"
              size="sm"
              variant="solid"
              color="accent"
              loading={isSaving}
              disabled={isSaving}
              onClick={() => onSave(step)}
            >
              {t`Save step`}
            </Button>,
          ]}
        />
      )}
    </StyledContainer>
  );
};
