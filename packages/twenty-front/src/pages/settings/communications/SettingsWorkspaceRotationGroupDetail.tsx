import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CommunicationChannelKind, SettingsPath } from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import { IconPlayerPause, IconPlayerPlay, IconTrash } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsSkeletonLoader } from '@/settings/components/SettingsSkeletonLoader';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import {
  type RotationGroupFormState,
  SettingsCommunicationRotationGroupForm,
} from '@/settings/workspace/rotation-groups/components/SettingsCommunicationRotationGroupForm';
import { useCommunicationRotationGroupMutations } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroupMutations';
import {
  useCommunicationRotationGroup,
  useCommunicationRotationGroupStats,
  useCommunicationRotationGroupUsages,
  useSimulateCommunicationRotationGroup,
} from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroups';
import { type CommunicationRotationGroup } from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { ConfirmationDialog } from '@/ui/layout/dialog/components/ConfirmationDialog';
import { useDialog } from '@/ui/layout/dialog/hooks/useDialog';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';
import { NotFound } from '~/pages/not-found/NotFound';

const DELETE_ROTATION_GROUP_MODAL_ID =
  'delete-communication-rotation-group-modal';

const StyledHeaderActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledSaveRow = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-top: ${themeCssVariables.spacing[2]};
`;

const StyledRow = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};

  &:last-child {
    border-bottom: none;
  }
`;

const StyledMetricsGrid = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[4]};
`;

const StyledSimControls = styled.div`
  align-items: flex-end;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  margin-bottom: ${themeCssVariables.spacing[2]};
`;

const StyledEmptyBox = styled.div`
  padding: ${themeCssVariables.spacing[3]};
`;

const toFormState = (
  group: CommunicationRotationGroup,
): RotationGroupFormState => ({
  name: group.name,
  description: group.description ?? '',
  strategy: group.strategy,
  stickyPerRecipient: group.stickyPerRecipient,
  stickyScope: group.stickyScope,
  espMatchingEnabled: group.espMatchingEnabled,
  bounceRateQuarantineThreshold: group.bounceRateQuarantineThreshold,
  quarantineMinSampleSize: group.quarantineMinSampleSize,
  failoverEnabled: group.failoverEnabled,
  autoAddNewChannels: group.autoAddNewChannels,
  isActive: group.isActive,
  members: group.members.map((member) => ({
    messageChannelId: member.messageChannelId,
    dailySendCapOverride: member.dailySendCapOverride,
    warmupEnabled: member.warmupEnabled,
    warmupStartCap: member.warmupStartCap,
    warmupIncrement: member.warmupIncrement,
    warmupIntervalDays: member.warmupIntervalDays,
    isEnabled: member.isEnabled,
  })),
});

export const SettingsWorkspaceRotationGroupDetail = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { rotationGroupId } = useParams<{ rotationGroupId: string }>();
  const { rotationGroup, loading, refetch } =
    useCommunicationRotationGroup(rotationGroupId);
  const { stats } = useCommunicationRotationGroupStats(rotationGroupId, 30);
  const { usages } = useCommunicationRotationGroupUsages(rotationGroupId);
  const {
    simulate,
    simulation,
    loading: simulating,
  } = useSimulateCommunicationRotationGroup();
  const {
    updateRotationGroup,
    deleteRotationGroup,
    clearMemberQuarantine,
    updating,
    deleting,
  } = useCommunicationRotationGroupMutations();
  const { openDialog } = useDialog();
  const { enqueueToast } = useToast();

  const [formState, setFormState] = useState<RotationGroupFormState | null>(
    null,
  );
  const [loadedGroupId, setLoadedGroupId] = useState<string | null>(null);
  const [simRecipientEmail, setSimRecipientEmail] = useState('');

  useEffect(() => {
    if (isDefined(rotationGroup) && loadedGroupId !== rotationGroup.id) {
      setLoadedGroupId(rotationGroup.id);
      setFormState(toFormState(rotationGroup));
    }
  }, [rotationGroup, loadedGroupId]);

  const existingMembersByChannelId = useMemo(
    () =>
      Object.fromEntries(
        (rotationGroup?.members ?? []).map((member) => [
          member.messageChannelId,
          member,
        ]),
      ),
    [rotationGroup],
  );

  if (loading) {
    return <SettingsSkeletonLoader />;
  }

  if (!isDefined(rotationGroup)) {
    return <NotFound />;
  }

  const effectiveFormState = formState ?? toFormState(rotationGroup);
  const canSave = effectiveFormState.name.trim().length > 0 && !updating;
  const isEmail = rotationGroup.channelKind === CommunicationChannelKind.EMAIL;

  const handleSave = async () => {
    try {
      const result = await updateRotationGroup({
        id: rotationGroup.id,
        name: effectiveFormState.name.trim(),
        description: effectiveFormState.description.trim() || null,
        strategy: effectiveFormState.strategy,
        stickyPerRecipient: effectiveFormState.stickyPerRecipient,
        stickyScope: effectiveFormState.stickyScope,
        espMatchingEnabled: effectiveFormState.espMatchingEnabled,
        bounceRateQuarantineThreshold:
          effectiveFormState.bounceRateQuarantineThreshold,
        quarantineMinSampleSize: effectiveFormState.quarantineMinSampleSize,
        failoverEnabled: effectiveFormState.failoverEnabled,
        autoAddNewChannels: effectiveFormState.autoAddNewChannels,
        members: effectiveFormState.members.map((member, index) => ({
          messageChannelId: member.messageChannelId,
          position: index,
          dailySendCapOverride: member.dailySendCapOverride,
          warmupEnabled: member.warmupEnabled,
          warmupStartCap: member.warmupStartCap,
          warmupIncrement: member.warmupIncrement,
          warmupIntervalDays: member.warmupIntervalDays,
          isEnabled: member.isEnabled,
        })),
      });

      if (isDefined(result.data?.updateCommunicationRotationGroup)) {
        setFormState(toFormState(result.data.updateCommunicationRotationGroup));
      }

      await refetch();
      enqueueToast({
        status: 'success',
        children: t`Rotation group saved`,
      });
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to update rotation group`,
      });
    }
  };

  const handleToggleActive = async () => {
    const isActive = !rotationGroup.isActive;

    try {
      await updateRotationGroup({ id: rotationGroup.id, isActive });
      await refetch();
      enqueueToast({
        status: 'success',
        children: isActive
          ? t`Rotation group resumed`
          : t`Rotation group paused`,
      });
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to update rotation group`,
      });
    }
  };

  const handleClearQuarantine = async (memberId: string) => {
    try {
      await clearMemberQuarantine(memberId);
      await refetch();
      enqueueToast({
        status: 'success',
        children: t`Account removed from quarantine`,
      });
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to clear quarantine`,
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteRotationGroup(rotationGroup.id);
      enqueueToast({
        status: 'success',
        children: t`Rotation group deleted`,
      });
      navigateSettings(SettingsPath.WorkspaceCommunications);
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to delete rotation group`,
      });
    }
  };

  const activeUsageCount = usages.filter(
    (usage) => usage.status === 'ACTIVE' || usage.status === 'SENDING',
  ).length;

  return (
    <SettingsPageLayout
      title={rotationGroup.name}
      links={[
        {
          children: t`Workspace`,
          href: getSettingsPath(SettingsPath.General),
        },
        {
          children: t(SETTINGS_COMMUNICATION_PAGE.label),
          href: getSettingsPath(SettingsPath.WorkspaceCommunications),
        },
        { children: rotationGroup.name },
      ]}
      actionButton={
        <StyledHeaderActions>
          <Status color={rotationGroup.isActive ? 'green' : 'gray'}>
            {rotationGroup.isActive ? t`Active` : t`Paused`}
          </Status>
          <Button
            startIcon={
              rotationGroup.isActive ? <IconPlayerPause /> : <IconPlayerPlay />
            }
            size="sm"
            variant="outline"
            disabled={updating}
            onClick={handleToggleActive}
          >
            {rotationGroup.isActive ? t`Pause` : t`Resume`}
          </Button>
          <Button
            startIcon={<IconTrash />}
            size="sm"
            disabled={deleting}
            onClick={() => openDialog(DELETE_ROTATION_GROUP_MODAL_ID)}
            variant="outline"
            color="danger"
          >
            {t`Delete`}
          </Button>
        </StyledHeaderActions>
      }
    >
      <SettingsPageContainer>
        <SettingsCommunicationRotationGroupForm
          channelKind={rotationGroup.channelKind}
          currentGroupId={rotationGroup.id}
          value={effectiveFormState}
          onChange={setFormState}
          existingMembersByChannelId={existingMembersByChannelId}
          onClearQuarantine={handleClearQuarantine}
          disabled={updating}
        />
        <StyledSaveRow>
          <Button
            variant="solid"
            color="accent"
            size="sm"
            loading={updating}
            disabled={!canSave}
            onClick={handleSave}
          >
            {t`Save changes`}
          </Button>
        </StyledSaveRow>

        <Section.Root>
          <Section.Header
            title={t`Performance (last 30 days)`}
            description={t`Delivery and engagement per account`}
          />
          <Card.Root>
            {stats.length === 0 ? (
              <StyledEmptyBox>
                <Text color="secondary">
                  {t`No sends recorded for accounts in this group over the last 30 days.`}
                </Text>
              </StyledEmptyBox>
            ) : (
              stats.map((row) => (
                <StyledRow key={row.messageChannelId}>
                  <Text weight="medium">
                    {row.displayName
                      ? `${row.displayName} (${row.handle})`
                      : row.handle}
                  </Text>
                  <StyledMetricsGrid>
                    <Text size="sm" color="secondary">
                      {t`Sent: ${row.sentCount}`}
                    </Text>
                    {isEmail ? (
                      <>
                        <Text size="sm" color="secondary">
                          {t`Open: ${row.openRate}%`}
                        </Text>
                        <Text size="sm" color="secondary">
                          {t`Reply: ${row.replyRate}%`}
                        </Text>
                        <Text size="sm" color="secondary">
                          {t`Bounce: ${row.bounceRate}%`}
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text size="sm" color="secondary">
                          {t`Accepted: ${row.acceptedCount}`}
                        </Text>
                        <Text size="sm" color="secondary">
                          {t`Reply: ${row.replyRate}%`}
                        </Text>
                      </>
                    )}
                  </StyledMetricsGrid>
                </StyledRow>
              ))
            )}
          </Card.Root>
        </Section.Root>

        <Section.Root>
          <Section.Header
            title={t`Simulate next picks`}
            description={t`Preview the next 5 senders without sending anything`}
          />
          <StyledSimControls>
            {isEmail && (
              <SettingsTextInput
                instanceId="rotation-sim-recipient-email"
                label={t`Test recipient email (optional)`}
                placeholder={t`prospect@gmail.com`}
                value={simRecipientEmail}
                onChange={setSimRecipientEmail}
                fullWidth
              />
            )}
            <Button
              startIcon={<IconPlayerPlay />}
              variant="outline"
              size="sm"
              loading={simulating}
              onClick={() =>
                simulate({
                  id: rotationGroup.id,
                  count: 5,
                  recipientEmail: simRecipientEmail.trim() || undefined,
                })
              }
            >
              {t`Simulate`}
            </Button>
          </StyledSimControls>
          {isDefined(simulation) && (
            <Card.Root>
              {isDefined(simulation.matchedEspProvider) && (
                <StyledRow>
                  <Text size="sm" color="secondary">
                    {t`Detected recipient ESP: ${simulation.matchedEspProvider}`}
                  </Text>
                </StyledRow>
              )}
              {simulation.nextPicks.length === 0 ? (
                <StyledEmptyBox>
                  <Text color="secondary">
                    {t`No accounts are currently eligible to send.`}
                  </Text>
                </StyledEmptyBox>
              ) : (
                simulation.nextPicks.map((pick) => (
                  <StyledRow key={pick.pickNumber}>
                    <Text weight="medium">
                      {`#${pick.pickNumber} · ${pick.displayName ? `${pick.displayName} (${pick.handle})` : pick.handle}`}
                    </Text>
                    <Text size="sm" color="tertiary">
                      {isDefined(pick.effectiveDailyCap)
                        ? t`${pick.sentToday}/${pick.effectiveDailyCap} today`
                        : t`${pick.sentToday} today`}
                    </Text>
                  </StyledRow>
                ))
              )}
              {simulation.skippedMembers.map((skipped) => (
                <StyledRow key={`skip-${skipped.messageChannelId}`}>
                  <Text color="tertiary">{skipped.handle}</Text>
                  <Status color="orange">{t`Skipped: ${skipped.reason}`}</Status>
                </StyledRow>
              ))}
            </Card.Root>
          )}
        </Section.Root>

        <Section.Root>
          <Section.Header
            title={t`Where used`}
            description={t`Sequences and workflows that send from this group`}
          />
          <Card.Root>
            {usages.length === 0 ? (
              <StyledEmptyBox>
                <Text color="secondary">
                  {t`Not currently referenced by any campaign sequence or workflow.`}
                </Text>
              </StyledEmptyBox>
            ) : (
              usages.map((usage) => (
                <StyledRow key={`${usage.kind}-${usage.id}`}>
                  <Text weight="medium">
                    {usage.name} ({usage.stepCount}{' '}
                    {usage.stepCount === 1 ? t`step` : t`steps`})
                  </Text>
                  <Status
                    color={
                      usage.status === 'ACTIVE' || usage.status === 'SENDING'
                        ? 'green'
                        : 'gray'
                    }
                  >
                    {usage.kind === 'CAMPAIGN_SEQUENCE'
                      ? t`Sequence · ${usage.status}`
                      : t`Workflow · ${usage.status}`}
                  </Status>
                </StyledRow>
              ))
            )}
          </Card.Root>
        </Section.Root>
      </SettingsPageContainer>
      <ConfirmationDialog
        dialogId={DELETE_ROTATION_GROUP_MODAL_ID}
        title={t`Delete rotation group`}
        subtitle={
          activeUsageCount > 0
            ? t`Warning: "${rotationGroup.name}" is used by ${activeUsageCount} active campaign(s) or workflow(s). Deleting it will cause future steps referencing this group to fail.`
            : t`Are you sure you want to delete "${rotationGroup.name}"? Workflows or sequences referencing this group will need another sender.`
        }
        onConfirmClick={handleDelete}
        confirmButtonText={t`Delete`}
        confirmButtonColor="danger"
        loading={deleting}
      />
    </SettingsPageLayout>
  );
};
