import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { type ReactNode, useState } from 'react';
import { CommunicationRotationStrategy } from 'twenty-shared/types';
import { Section } from 'twenty-ui/components/layout';
import {
  IconChevronDown,
  IconChevronRight,
  IconPlus,
  IconRefresh,
} from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import {
  type CommunicationRotationGroup,
  type CommunicationRotationGroupMember,
} from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';
import { Table } from '@/ui/layout/table/components/Table';
import { TableCell } from '@/ui/layout/table/components/TableCell';
import { TableHeader } from '@/ui/layout/table/components/TableHeader';
import { TableRow } from '@/ui/layout/table/components/TableRow';

const CHEVRON_COLUMN_WIDTH = themeCssVariables.spacing[8];
const HEADER_PADDING = `0 ${themeCssVariables.spacing[2]} 0 ${themeCssVariables.spacing[2]}`;
const GRID_COLUMNS = `1fr 1fr ${CHEVRON_COLUMN_WIDTH}`;

const StyledTableBody = styled.div`
  display: flex;
  flex-direction: column;
  padding-bottom: ${themeCssVariables.spacing[2]};
  padding-top: ${themeCssVariables.spacing[2]};
`;

const StyledGroupHeaderWrapper = styled.div`
  background-color: ${themeCssVariables.background.secondary};
  border-radius: ${themeCssVariables.border.radius.sm};
  margin-top: ${themeCssVariables.spacing[1]};

  &:first-child {
    margin-top: 0;
  }

  > * {
    &:hover {
      background-color: ${themeCssVariables.background.transparent.light};
      cursor: pointer;
    }
  }
`;

const StyledUngroupedHeader = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  margin-top: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[1.5]} ${themeCssVariables.spacing[2]};
`;

const StyledGroupTitle = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[1.5]};
  min-width: 0;
`;

const StyledExpandButton = styled.button`
  align-items: center;
  background: transparent;
  border: none;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.tertiary};
  cursor: pointer;
  display: inline-flex;
  height: 20px;
  justify-content: center;
  padding: 0;
  width: 20px;

  &:hover {
    background-color: ${themeCssVariables.background.transparent.medium};
    color: ${themeCssVariables.font.color.primary};
  }
`;

const StyledNestedChildren = styled.div`
  border-left: 1px solid ${themeCssVariables.border.color.light};
  margin-bottom: ${themeCssVariables.spacing[1]};
  margin-left: ${themeCssVariables.spacing[4]};
  padding-left: ${themeCssVariables.spacing[2]};
`;

const StyledRowWrapper = styled.div<{ clickable: boolean }>`
  ${({ clickable }) =>
    clickable
      ? `
        > * {
          &:hover {
            background-color: ${themeCssVariables.background.transparent.light};
            cursor: pointer;
          }
        }
      `
      : ''}
`;

const StyledEmptyGroupRow = styled.div`
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[2]};
`;

const StyledFooter = styled.div`
  border-top: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
  padding-top: ${themeCssVariables.spacing[2]};
`;

type SettingsWorkspaceGroupedChannelTableProps<TChannel extends { id: string }> =
  {
    title: string;
    description: string;
    primaryColumnLabel: string;
    statusColumnLabel: string;
    channels: TChannel[];
    rotationGroups: CommunicationRotationGroup[];
    renderChannelSource: (channel: TChannel) => ReactNode;
    renderChannelStatus: (channel: TChannel) => ReactNode;
    renderFallbackMemberSource?: (
      member: CommunicationRotationGroupMember,
    ) => ReactNode;
    renderFallbackMemberStatus?: (
      member: CommunicationRotationGroupMember,
    ) => ReactNode;
    onChannelClick: (channel: TChannel) => void;
    onFallbackMemberClick?: (member: CommunicationRotationGroupMember) => void;
    onRotationGroupClick: (group: CommunicationRotationGroup) => void;
    addChannelLabel: string;
    onAddChannelClick: () => void;
    addGroupLabel: string;
    onAddGroupClick: () => void;
  };

export const SettingsWorkspaceGroupedChannelTable = <
  TChannel extends { id: string },
>({
  title,
  description,
  primaryColumnLabel,
  statusColumnLabel,
  channels,
  rotationGroups,
  renderChannelSource,
  renderChannelStatus,
  renderFallbackMemberSource,
  renderFallbackMemberStatus,
  onChannelClick,
  onFallbackMemberClick,
  onRotationGroupClick,
  addChannelLabel,
  onAddChannelClick,
  addGroupLabel,
  onAddGroupClick,
}: SettingsWorkspaceGroupedChannelTableProps<TChannel>) => {
  const { t } = useLingui();
  const theme = useTheme();
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<
    Record<string, boolean>
  >({});

  const channelById = new Map(channels.map((channel) => [channel.id, channel]));
  const groupedChannelIds = new Set(
    rotationGroups.flatMap((group) =>
      group.members.map((member) => member.messageChannelId),
    ),
  );
  const ungroupedChannels = channels.filter(
    (channel) => !groupedChannelIds.has(channel.id),
  );

  const hasAnyContent = channels.length > 0 || rotationGroups.length > 0;

  const toggleCollapse = (groupId: string) => {
    setCollapsedGroupIds((previous) => ({
      ...previous,
      [groupId]: !previous[groupId],
    }));
  };

  return (
    <Section.Root>
      <Section.Header title={title} description={description} />
      {hasAnyContent && (
        <Table>
          <TableRow gridAutoColumns={GRID_COLUMNS}>
            <TableHeader padding={HEADER_PADDING}>
              {primaryColumnLabel}
            </TableHeader>
            <TableHeader align="right" padding={HEADER_PADDING}>
              {statusColumnLabel}
            </TableHeader>
            <TableHeader padding={HEADER_PADDING} />
          </TableRow>
          <StyledTableBody>
            {rotationGroups.map((group) => {
              const isCollapsed = Boolean(collapsedGroupIds[group.id]);
              const strategyLabel =
                group.strategy ===
                CommunicationRotationStrategy.LEAST_USED_TODAY
                  ? t`Least used today`
                  : t`Round robin`;

              return (
                <div key={group.id}>
                  <StyledGroupHeaderWrapper>
                    <TableRow
                      gridAutoColumns={GRID_COLUMNS}
                      onClick={() => onRotationGroupClick(group)}
                    >
                      <TableCell>
                        <StyledGroupTitle>
                          <StyledExpandButton
                            type="button"
                            aria-label={
                              isCollapsed ? t`Expand group` : t`Collapse group`
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              toggleCollapse(group.id);
                            }}
                          >
                            {isCollapsed ? (
                              <IconChevronRight size={14} />
                            ) : (
                              <IconChevronDown size={14} />
                            )}
                          </StyledExpandButton>
                          <IconRefresh
                            size={theme.icon.size.sm}
                            stroke={theme.icon.stroke.sm}
                            color={theme.font.color.secondary}
                          />
                          <Text weight="medium">{group.name}</Text>
                          <Text size="sm" color="tertiary">
                            · {strategyLabel}
                          </Text>
                        </StyledGroupTitle>
                      </TableCell>
                      <TableCell align="right">
                        {!group.isActive ? (
                          <Status color="gray">{t`Paused`}</Status>
                        ) : (
                          <Status
                            color={group.activeMemberCount > 0 ? 'green' : 'red'}
                          >
                            {t`${group.activeMemberCount}/${group.totalMemberCount} active`}
                          </Status>
                        )}
                      </TableCell>
                      <TableCell
                        align="right"
                        color={themeCssVariables.font.color.light}
                      >
                        <IconChevronRight size={16} />
                      </TableCell>
                    </TableRow>
                  </StyledGroupHeaderWrapper>

                  {!isCollapsed && (
                    <StyledNestedChildren>
                      {group.members.length === 0 ? (
                        <StyledEmptyGroupRow>
                          <Text size="sm" color="tertiary">
                            {t`No accounts in this group`}
                          </Text>
                        </StyledEmptyGroupRow>
                      ) : (
                        group.members.map((member) => {
                          const channel = channelById.get(
                            member.messageChannelId,
                          );

                          if (channel) {
                            return (
                              <StyledRowWrapper
                                key={`${group.id}-${channel.id}`}
                                clickable
                              >
                                <TableRow
                                  gridAutoColumns={GRID_COLUMNS}
                                  onClick={() => onChannelClick(channel)}
                                >
                                  <TableCell>
                                    {renderChannelSource(channel)}
                                  </TableCell>
                                  <TableCell align="right">
                                    {renderChannelStatus(channel)}
                                  </TableCell>
                                  <TableCell
                                    align="right"
                                    color={themeCssVariables.font.color.light}
                                  >
                                    <IconChevronRight size={16} />
                                  </TableCell>
                                </TableRow>
                              </StyledRowWrapper>
                            );
                          }

                          return (
                            <StyledRowWrapper
                              key={`${group.id}-${member.id}`}
                              clickable={Boolean(onFallbackMemberClick)}
                            >
                              <TableRow
                                gridAutoColumns={GRID_COLUMNS}
                                onClick={
                                  onFallbackMemberClick
                                    ? () => onFallbackMemberClick(member)
                                    : undefined
                                }
                              >
                                <TableCell>
                                  {renderFallbackMemberSource ? (
                                    renderFallbackMemberSource(member)
                                  ) : (
                                    <Text weight="medium">
                                      {member.displayName
                                        ? `${member.displayName} (${member.handle})`
                                        : member.handle}
                                    </Text>
                                  )}
                                </TableCell>
                                <TableCell align="right">
                                  {renderFallbackMemberStatus ? (
                                    renderFallbackMemberStatus(member)
                                  ) : (
                                    <Status
                                      color={member.isHealthy ? 'green' : 'red'}
                                    >
                                      {member.isHealthy
                                        ? t`Active`
                                        : (member.healthReason ?? t`Unhealthy`)}
                                    </Status>
                                  )}
                                </TableCell>
                                <TableCell
                                  align="right"
                                  color={themeCssVariables.font.color.light}
                                >
                                  {onFallbackMemberClick && (
                                    <IconChevronRight size={16} />
                                  )}
                                </TableCell>
                              </TableRow>
                            </StyledRowWrapper>
                          );
                        })
                      )}
                    </StyledNestedChildren>
                  )}
                </div>
              );
            })}

            {ungroupedChannels.length > 0 && (
              <div>
                {rotationGroups.length > 0 && (
                  <StyledUngroupedHeader>
                    <Text size="xs" weight="semibold" color="tertiary">
                      {t`Ungrouped`}
                    </Text>
                  </StyledUngroupedHeader>
                )}
                {ungroupedChannels.map((channel) => (
                  <StyledRowWrapper key={channel.id} clickable>
                    <TableRow
                      gridAutoColumns={GRID_COLUMNS}
                      onClick={() => onChannelClick(channel)}
                    >
                      <TableCell>{renderChannelSource(channel)}</TableCell>
                      <TableCell align="right">
                        {renderChannelStatus(channel)}
                      </TableCell>
                      <TableCell
                        align="right"
                        color={themeCssVariables.font.color.light}
                      >
                        <IconChevronRight size={16} />
                      </TableCell>
                    </TableRow>
                  </StyledRowWrapper>
                ))}
              </div>
            )}
          </StyledTableBody>
        </Table>
      )}
      <StyledFooter>
        <Button
          startIcon={<IconPlus />}
          size="sm"
          onClick={onAddGroupClick}
          variant="outline"
        >
          {addGroupLabel}
        </Button>
        <Button
          startIcon={<IconPlus />}
          size="sm"
          onClick={onAddChannelClick}
          variant="outline"
        >
          {addChannelLabel}
        </Button>
      </StyledFooter>
    </Section.Root>
  );
};
