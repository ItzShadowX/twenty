import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CommunicationChannelKind,
  CommunicationRotationStickyScope,
  CommunicationRotationStrategy,
  SettingsPath,
} from 'twenty-shared/types';
import { getSettingsPath, isDefined } from 'twenty-shared/utils';
import { useToast } from 'twenty-ui/components/feedback';
import { Button } from 'twenty-ui/primitives/input';
import { themeCssVariables } from 'twenty-ui/theme';

import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { SETTINGS_COMMUNICATION_PAGE } from '@/settings/workspace/constants/SettingsCommunicationPage';
import {
  type RotationGroupFormState,
  SettingsCommunicationRotationGroupForm,
} from '@/settings/workspace/rotation-groups/components/SettingsCommunicationRotationGroupForm';
import { useCommunicationRotationGroupMutations } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroupMutations';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const StyledFooterRow = styled.div`
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
  margin-top: ${themeCssVariables.spacing[2]};
`;

const parseChannelKindParam = (
  raw: string | undefined,
): CommunicationChannelKind => {
  if (raw === CommunicationChannelKind.LINKEDIN) {
    return CommunicationChannelKind.LINKEDIN;
  }

  return CommunicationChannelKind.EMAIL;
};

export const SettingsWorkspaceNewRotationGroup = () => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { enqueueToast } = useToast();
  const { channelKind: rawChannelKind } = useParams<{ channelKind: string }>();
  const channelKind = parseChannelKindParam(rawChannelKind);

  const { createRotationGroup, creating } =
    useCommunicationRotationGroupMutations();

  const [formState, setFormState] = useState<RotationGroupFormState>({
    name: '',
    description: '',
    strategy: CommunicationRotationStrategy.ROUND_ROBIN,
    stickyPerRecipient: true,
    stickyScope: CommunicationRotationStickyScope.RECIPIENT,
    espMatchingEnabled: false,
    bounceRateQuarantineThreshold:
      channelKind === CommunicationChannelKind.EMAIL ? 5 : null,
    quarantineMinSampleSize: 20,
    failoverEnabled: true,
    autoAddNewChannels: false,
    isActive: true,
    members: [],
  });

  const canSave = formState.name.trim().length > 0 && !creating;

  const handleCreate = async () => {
    try {
      const result = await createRotationGroup({
        name: formState.name.trim(),
        description: formState.description.trim() || null,
        channelKind,
        strategy: formState.strategy,
        stickyPerRecipient: formState.stickyPerRecipient,
        stickyScope: formState.stickyScope,
        espMatchingEnabled: formState.espMatchingEnabled,
        bounceRateQuarantineThreshold: formState.bounceRateQuarantineThreshold,
        quarantineMinSampleSize: formState.quarantineMinSampleSize,
        failoverEnabled: formState.failoverEnabled,
        autoAddNewChannels: formState.autoAddNewChannels,
        isActive: true,
        members: formState.members.map((member, index) => ({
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

      const createdId = result.data?.createCommunicationRotationGroup.id;

      enqueueToast({
        status: 'success',
        children: t`Rotation group created`,
      });

      if (isDefined(createdId)) {
        navigateSettings(SettingsPath.CommunicationRotationGroupDetail, {
          rotationGroupId: createdId,
        });
      } else {
        navigateSettings(SettingsPath.WorkspaceCommunications);
      }
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to create rotation group`,
      });
    }
  };

  return (
    <SettingsPageLayout
      title={t`New rotation group`}
      links={[
        {
          children: t`Workspace`,
          href: getSettingsPath(SettingsPath.General),
        },
        {
          children: t(SETTINGS_COMMUNICATION_PAGE.label),
          href: getSettingsPath(SettingsPath.WorkspaceCommunications),
        },
        { children: t`New rotation group` },
      ]}
    >
      <SettingsPageContainer>
        <SettingsCommunicationRotationGroupForm
          channelKind={channelKind}
          value={formState}
          onChange={setFormState}
          disabled={creating}
        />
        <StyledFooterRow>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigateSettings(SettingsPath.WorkspaceCommunications)
            }
            disabled={creating}
          >
            {t`Cancel`}
          </Button>
          <Button
            variant="solid"
            color="accent"
            size="sm"
            loading={creating}
            disabled={!canSave}
            onClick={handleCreate}
          >
            {t`Create rotation group`}
          </Button>
        </StyledFooterRow>
      </SettingsPageContainer>
    </SettingsPageLayout>
  );
};
