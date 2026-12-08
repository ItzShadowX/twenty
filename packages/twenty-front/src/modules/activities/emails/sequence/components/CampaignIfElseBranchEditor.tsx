import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { type CampaignConditionPredicate } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { type StepIfElseBranch } from 'twenty-shared/workflow';
import { type SelectOption } from 'twenty-ui/primitives/input';
import { themeCssVariables } from 'twenty-ui/theme';

import { FormTextFieldInput } from '@/object-record/record-field/ui/form-types/components/FormTextFieldInput';
import { Select } from '@/ui/input/components/Select';
import { type WorkflowStep } from '@/workflow/types/Workflow';
import { getPreviousSteps } from '@/workflow/workflow-steps/utils/getWorkflowPreviousSteps';

const StyledBranchCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  width: 100%;
`;

type CampaignIfElseBranchEditorProps = {
  branch: StepIfElseBranch;
  allSteps: WorkflowStep[];
  currentStepId: string;
  readonly: boolean;
  onUpdatePredicate: (predicate: CampaignConditionPredicate) => void;
};

export const CampaignIfElseBranchEditor = ({
  branch,
  allSteps,
  currentStepId,
  readonly,
  onUpdatePredicate,
}: CampaignIfElseBranchEditorProps) => {
  const { t } = useLingui();

  const currentStep = allSteps.find((step) => step.id === currentStepId);
  const previousSteps = isDefined(currentStep)
    ? getPreviousSteps({ steps: allSteps, currentStep })
    : [];

  const emailSteps = previousSteps.filter((step) => step.type === 'SEND_EMAIL');
  const linkedInConnectionSteps = previousSteps.filter(
    (step) => step.type === 'SEND_LINKEDIN_CONNECTION',
  );

  const predicate: NonNullable<StepIfElseBranch['campaignPredicate']> =
    branch.campaignPredicate ??
    ({
      kind: emailSteps.length > 0 ? 'EMAIL_OPENED' : 'HAS_LINKEDIN_PROFILE',
      ...(emailSteps.length > 0 ? { targetStepId: emailSteps[0].id } : {}),
    } as CampaignConditionPredicate);

  const emailStepOptions: SelectOption<string>[] = emailSteps.map((step) => ({
    label: step.name || t`Send Email`,
    value: step.id,
  }));

  const linkedInConnectionOptions: SelectOption<string>[] =
    linkedInConnectionSteps.map((step) => ({
      label: step.name || t`LinkedIn Connection`,
      value: step.id,
    }));

  return (
    <StyledBranchCard>
      {(predicate.kind === 'EMAIL_OPENED' ||
        predicate.kind === 'LINK_CLICKED') && (
        <Select
          dropdownId={`campaign-branch-email-step-${branch.id}`}
          label={t`Email step`}
          fullWidth
          disabled={readonly}
          value={predicate.targetStepId}
          options={emailStepOptions}
          emptyOption={{ label: t`Select email step`, value: '' }}
          onChange={(targetStepId) =>
            onUpdatePredicate({
              ...predicate,
              targetStepId,
            })
          }
        />
      )}

      {predicate.kind === 'LINK_CLICKED' && (
        <FormTextFieldInput
          label={t`URL contains (optional)`}
          placeholder={t`e.g. pricing`}
          readonly={readonly}
          defaultValue={predicate.urlContains ?? ''}
          onChange={(value) =>
            onUpdatePredicate({
              ...predicate,
              urlContains: value || null,
            })
          }
        />
      )}

      {predicate.kind === 'REPLIED' && (
        <Select
          dropdownId={`campaign-branch-reply-channel-${branch.id}`}
          label={t`Channel`}
          fullWidth
          disabled={readonly}
          value={predicate.channel ?? 'ANY'}
          options={[
            { label: t`Any channel`, value: 'ANY' },
            { label: t`Email`, value: 'EMAIL' },
            { label: t`LinkedIn`, value: 'LINKEDIN' },
          ]}
          onChange={(channel) =>
            onUpdatePredicate({
              ...predicate,
              channel: channel as 'ANY' | 'EMAIL' | 'LINKEDIN',
            })
          }
        />
      )}

      {predicate.kind === 'LINKEDIN_CONNECTION_ACCEPTED' && (
        <Select
          dropdownId={`campaign-branch-li-step-${branch.id}`}
          label={t`LinkedIn connection step`}
          fullWidth
          disabled={readonly}
          value={predicate.targetStepId}
          options={linkedInConnectionOptions}
          emptyOption={{
            label: isDefined(linkedInConnectionOptions[0])
              ? t`Select LinkedIn step`
              : t`Add a LinkedIn connection step first`,
            value: '',
          }}
          onChange={(targetStepId) =>
            onUpdatePredicate({
              ...predicate,
              targetStepId,
            })
          }
        />
      )}
    </StyledBranchCard>
  );
};
