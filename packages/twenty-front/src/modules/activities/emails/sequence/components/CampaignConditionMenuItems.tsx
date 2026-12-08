import { useLingui } from '@lingui/react/macro';
import { doNotTranslate } from 'twenty-shared/i18n';
import { type CampaignConditionPredicate } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { ListItemButton } from 'twenty-ui/components/navigation';
import {
  type IconComponent,
  IconArrowBackUp,
  IconBrandLinkedin,
  IconClick,
  IconEye,
  IconUserPlus,
} from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme';

import { ListItemIconContainer } from '@/ui/navigation/list-item/components/ListItemIconContainer';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { flowComponentState } from '@/workflow/states/flowComponentState';
import { workflowSelectedNodeComponentState } from '@/workflow/workflow-diagram/states/workflowSelectedNodeComponentState';
import { workflowInsertStepIdsComponentState } from '@/workflow/workflow-steps/states/workflowInsertStepIdsComponentState';
import { getPreviousSteps } from '@/workflow/workflow-steps/utils/getWorkflowPreviousSteps';

type CampaignCondition = {
  key: string;
  label: string;
  Icon: IconComponent;
  predicate: CampaignConditionPredicate | null;
  missingStepText?: string;
};

export const CampaignConditionMenuItems = ({
  onSelect,
}: {
  onSelect: (predicate: CampaignConditionPredicate) => void;
}) => {
  const { t } = useLingui();
  const flow = useAtomComponentStateValue(flowComponentState);
  const { parentStepId } = useAtomComponentStateValue(
    workflowInsertStepIdsComponentState,
  );
  const workflowSelectedNode = useAtomComponentStateValue(
    workflowSelectedNodeComponentState,
  );

  const steps = flow?.steps ?? [];
  const anchorStep = steps.find(
    (step) => step.id === (parentStepId ?? workflowSelectedNode),
  );
  // A new step follows its parent; a retyped placeholder only follows what is above it
  const upstreamSteps = isDefined(anchorStep)
    ? [
        ...getPreviousSteps({ steps, currentStep: anchorStep }),
        ...(isDefined(parentStepId) ? [anchorStep] : []),
      ]
    : [];

  const nearestEmailStep = upstreamSteps.findLast(
    (step) => step.type === 'SEND_EMAIL',
  );
  const nearestConnectionStep = upstreamSteps.findLast(
    (step) => step.type === 'SEND_LINKEDIN_CONNECTION',
  );

  const conditions: CampaignCondition[] = [
    {
      key: 'EMAIL_OPENED',
      label: t`Email opened`,
      Icon: IconEye,
      predicate: isDefined(nearestEmailStep)
        ? { kind: 'EMAIL_OPENED', targetStepId: nearestEmailStep.id }
        : null,
      missingStepText: t`Needs an email`,
    },
    {
      key: 'LINK_CLICKED',
      label: t`Link clicked`,
      Icon: IconClick,
      predicate: isDefined(nearestEmailStep)
        ? {
            kind: 'LINK_CLICKED',
            targetStepId: nearestEmailStep.id,
            urlContains: null,
          }
        : null,
      missingStepText: t`Needs an email`,
    },
    {
      key: 'REPLIED',
      label: t`Replied`,
      Icon: IconArrowBackUp,
      predicate: {
        kind: 'REPLIED',
        targetStepId: null,
        channel: doNotTranslate('ANY'),
      },
    },
    {
      key: 'LINKEDIN_CONNECTION_ACCEPTED',
      label: t`Connection accepted`,
      Icon: IconUserPlus,
      predicate: isDefined(nearestConnectionStep)
        ? {
            kind: 'LINKEDIN_CONNECTION_ACCEPTED',
            targetStepId: nearestConnectionStep.id,
          }
        : null,
      missingStepText: t`Needs a connection`,
    },
    {
      key: 'HAS_LINKEDIN_PROFILE',
      label: t`Has LinkedIn profile`,
      Icon: IconBrandLinkedin,
      predicate: { kind: 'HAS_LINKEDIN_PROFILE' },
    },
  ];

  return (
    <>
      {conditions.map(({ key, label, Icon, predicate, missingStepText }) => (
        <ListItemButton
          key={key}
          startIcon={
            <ListItemIconContainer>
              <Icon color={themeCssVariables.color.green} size={16} />
            </ListItemIconContainer>
          }
          disabled={!isDefined(predicate)}
          description={isDefined(predicate) ? undefined : missingStepText}
          onClick={() => {
            if (isDefined(predicate)) {
              onSelect(predicate);
            }
          }}
        >
          {label}
        </ListItemButton>
      ))}
    </>
  );
};
