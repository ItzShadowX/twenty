import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import {
  CommunicationChannelKind,
  CommunicationRotationStrategy,
  SettingsPath,
} from 'twenty-shared/types';
import { Status } from 'twenty-ui/primitives/data-display';
import { IconRefresh } from 'twenty-ui/icon';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import { SettingsSectionAnchor } from '@/settings/components/SettingsSectionAnchor';
import { SettingsTableListSection } from '@/settings/components/SettingsTableListSection';
import { useCommunicationRotationGroups } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroups';
import { type CommunicationRotationGroup } from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';
import { useNavigateSettings } from '~/hooks/useNavigateSettings';

const StyledNameCell = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
`;

const StyledRightCell = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
`;

type RotationGroupNameCellProps = {
  item: CommunicationRotationGroup;
};

type RotationGroupStrategyCellProps = {
  item: CommunicationRotationGroup;
};

type RotationGroupStatusCellProps = {
  item: CommunicationRotationGroup;
};

const RotationGroupNameCell = ({ item }: RotationGroupNameCellProps) => {
  const theme = useTheme();

  return (
    <StyledNameCell>
      <IconRefresh
        size={theme.icon.size.md}
        stroke={theme.icon.stroke.sm}
        color={theme.font.color.secondary}
      />
      <Text weight="medium">{item.name}</Text>
    </StyledNameCell>
  );
};

const RotationGroupStrategyCell = ({
  item,
}: RotationGroupStrategyCellProps) => {
  const { t } = useLingui();

  const label =
    item.strategy === CommunicationRotationStrategy.LEAST_USED_TODAY
      ? t`Least used today`
      : t`Round robin`;

  return <Text color="secondary">{label}</Text>;
};

const RotationGroupStatusCell = ({ item }: RotationGroupStatusCellProps) => {
  const { t } = useLingui();

  if (!item.isActive) {
    return (
      <StyledRightCell>
        <Status color="gray">{t`Paused`}</Status>
      </StyledRightCell>
    );
  }

  const hasHealthyAccounts = item.activeMemberCount > 0;

  return (
    <StyledRightCell>
      <Status color={hasHealthyAccounts ? 'green' : 'red'}>
        {t`${item.activeMemberCount}/${item.totalMemberCount} active`}
      </Status>
    </StyledRightCell>
  );
};

type SettingsWorkspaceRotationGroupsSectionProps = {
  channelKind: CommunicationChannelKind;
  sectionId: string;
};

export const SettingsWorkspaceRotationGroupsSection = ({
  channelKind,
  sectionId,
}: SettingsWorkspaceRotationGroupsSectionProps) => {
  const { t } = useLingui();
  const navigateSettings = useNavigateSettings();
  const { rotationGroups } = useCommunicationRotationGroups(channelKind);

  const description =
    channelKind === CommunicationChannelKind.EMAIL
      ? t`Distribute outbound emails across shared and personal accounts with round-robin or capacity-aware rotation`
      : t`Distribute LinkedIn connection requests and messages across multiple accounts with automatic failover`;

  return (
    <SettingsSectionAnchor sectionId={sectionId}>
      <SettingsTableListSection<CommunicationRotationGroup>
        title={t`Rotation groups`}
        description={description}
        items={rotationGroups}
        columns={[
          { label: t`Group`, Cell: RotationGroupNameCell },
          { label: t`Strategy`, Cell: RotationGroupStrategyCell },
          {
            label: t`Accounts`,
            align: 'right',
            Cell: RotationGroupStatusCell,
          },
        ]}
        gridAutoColumns="1.4fr 1fr 1fr"
        showRowChevron
        onRowClick={(group) =>
          navigateSettings(SettingsPath.CommunicationRotationGroupDetail, {
            rotationGroupId: group.id,
          })
        }
        footerButtonLabel={t`Add rotation group`}
        onFooterButtonClick={() =>
          navigateSettings(SettingsPath.NewCommunicationRotationGroup, {
            channelKind,
          })
        }
      />
    </SettingsSectionAnchor>
  );
};
