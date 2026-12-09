import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { type DragEvent, type ReactNode, useEffect, useState } from 'react';
import {
  type CommunicationChannelKind,
  CommunicationRotationStrategy,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Callout, useToast } from 'twenty-ui/components/feedback';
import { Section } from 'twenty-ui/components/layout';
import {
  IconAlertTriangle,
  IconChevronDown,
  IconChevronRight,
  IconGripVertical,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlus,
  IconRefresh,
} from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button, Switch } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import { useCommunicationRotationGroupMutations } from '@/settings/workspace/rotation-groups/hooks/useCommunicationRotationGroupMutations';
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
const GRID_COLUMNS = `1fr auto ${CHEVRON_COLUMN_WIDTH}`;

const StyledBannerWrapper = styled.div`
  margin-bottom: ${themeCssVariables.spacing[3]};
`;

const StyledTableBody = styled.div`
  display: flex;
  flex-direction: column;
  padding-bottom: ${themeCssVariables.spacing[2]};
  padding-top: ${themeCssVariables.spacing[2]};
`;

const StyledGroupContainer = styled.div<{ isDropTarget: boolean }>`
  border: 1px solid
    ${({ isDropTarget }) =>
      isDropTarget ? themeCssVariables.color.blue : 'transparent'};
  border-radius: ${themeCssVariables.border.radius.sm};
  margin-top: ${themeCssVariables.spacing[1]};
  transition: border-color 120ms ease;

  &:first-child {
    margin-top: 0;
  }
`;

const StyledGroupHeaderWrapper = styled.div`
  background-color: ${themeCssVariables.background.secondary};
  border-radius: ${themeCssVariables.border.radius.sm};

  > * {
    &:hover {
      background-color: ${themeCssVariables.background.transparent.light};
      cursor: pointer;
    }
  }
`;

const StyledUngroupedContainer = styled.div<{ isDropTarget: boolean }>`
  border: 1px dashed
    ${({ isDropTarget }) =>
      isDropTarget ? themeCssVariables.color.blue : 'transparent'};
  border-radius: ${themeCssVariables.border.radius.sm};
  margin-top: ${themeCssVariables.spacing[2]};
  transition: border-color 120ms ease;
`;

const StyledUngroupedHeader = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  padding: ${themeCssVariables.spacing[1.5]} ${themeCssVariables.spacing[2]};
`;

const StyledGroupTitle = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: nowrap;
  gap: ${themeCssVariables.spacing[1.5]};
  min-width: 0;
`;

const StyledGroupMeta = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
`;

const StyledExpandButton = styled.button`
  align-items: center;
  background: transparent;
  border: none;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.tertiary};
  cursor: pointer;
  display: inline-flex;
  flex-shrink: 0;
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

const StyledRowWrapper = styled.div<{
  clickable: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
}>`
  border-top: 2px solid
    ${({ isDropTarget }) =>
      isDropTarget ? themeCssVariables.color.blue : 'transparent'};
  opacity: ${({ isDragging }) => (isDragging ? 0.45 : 1)};
  transition:
    opacity 120ms ease,
    border-color 120ms ease;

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

const StyledSourceWithHandle = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[1.5]};
  min-width: 0;
`;

const StyledDragHandle = styled.span`
  align-items: center;
  color: ${themeCssVariables.font.color.extraLight};
  cursor: grab;
  display: inline-flex;
  flex-shrink: 0;

  &:hover {
    color: ${themeCssVariables.font.color.tertiary};
  }
`;

const StyledRowActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
`;

const StyledGroupSelect = styled.select`
  background-color: transparent;
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.secondary};
  cursor: pointer;
  font-size: ${themeCssVariables.font.size.xs};
  height: 24px;
  max-width: 132px;
  padding: 0 ${themeCssVariables.spacing[1.5]};

  &:hover {
    border-color: ${themeCssVariables.border.color.strong};
    color: ${themeCssVariables.font.color.primary};
  }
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

const getCollapsedStorageKey = (channelKind: CommunicationChannelKind) =>
  `twenty:rotation-groups-collapsed:${channelKind}`;

const readCollapsedState = (
  channelKind: CommunicationChannelKind,
): Record<string, boolean> => {
  try {
    const raw = window.localStorage.getItem(
      getCollapsedStorageKey(channelKind),
    );

    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw);

    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

const isMemberQuarantined = (member: CommunicationRotationGroupMember) =>
  Boolean(
    member.quarantinedUntil &&
    new Date(member.quarantinedUntil).getTime() > Date.now(),
  );

type SettingsWorkspaceGroupedChannelTableProps<
  TChannel extends { id: string },
> = {
  channelKind: CommunicationChannelKind;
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
  channelKind,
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
  const { enqueueToast } = useToast();
  const {
    updateRotationGroup,
    moveChannelToRotationGroup,
    toggleRotationGroupMemberEnabled,
    updating,
    movingChannel,
    togglingMemberEnabled,
  } = useCommunicationRotationGroupMutations();

  const [collapsedGroupIds, setCollapsedGroupIds] = useState<
    Record<string, boolean>
  >(() => readCollapsedState(channelKind));

  const [draggedChannelId, setDraggedChannelId] = useState<string | null>(null);
  const [dropTargetGroupId, setDropTargetGroupId] = useState<string | null>(
    null,
  );
  const [dropTargetMemberKey, setDropTargetMemberKey] = useState<string | null>(
    null,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getCollapsedStorageKey(channelKind),
        JSON.stringify(collapsedGroupIds),
      );
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }, [channelKind, collapsedGroupIds]);

  const channelById = new Map(channels.map((channel) => [channel.id, channel]));
  const groupedChannelIds = new Set(
    rotationGroups.flatMap((group) =>
      group.members.map((member) => member.messageChannelId),
    ),
  );
  const ungroupedChannels = channels.filter(
    (channel) => !groupedChannelIds.has(channel.id),
  );

  const degradedGroups = rotationGroups.filter(
    (group) =>
      group.isActive &&
      (group.activeMemberCount === 0 ||
        group.members.some(
          (member) =>
            member.isEnabled &&
            (!member.isHealthy || isMemberQuarantined(member)),
        )),
  );
  const firstDegradedGroup = degradedGroups[0];

  const hasAnyContent = channels.length > 0 || rotationGroups.length > 0;
  const isDraggingGroupedChannel =
    draggedChannelId !== null && groupedChannelIds.has(draggedChannelId);

  const toggleCollapse = (groupId: string) => {
    setCollapsedGroupIds((previous) => ({
      ...previous,
      [groupId]: !previous[groupId],
    }));
  };

  const resetDragState = () => {
    setDraggedChannelId(null);
    setDropTargetGroupId(null);
    setDropTargetMemberKey(null);
  };

  const handleDragStart = (event: DragEvent, messageChannelId: string) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', messageChannelId);
    setDraggedChannelId(messageChannelId);
  };

  const handleDropOnGroup = async (
    event: DragEvent,
    targetGroupId: string | null,
    targetPosition?: number,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const messageChannelId =
      draggedChannelId || event.dataTransfer.getData('text/plain');

    resetDragState();

    if (!messageChannelId) {
      return;
    }

    try {
      await moveChannelToRotationGroup(
        messageChannelId,
        targetGroupId,
        targetPosition ?? null,
      );
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error ? error.message : t`Failed to move account`,
      });
    }
  };

  const handleGroupSelectChange = async (
    messageChannelId: string,
    nextValue: string,
  ) => {
    const targetGroupId = nextValue === '__ungrouped__' ? null : nextValue;

    try {
      await moveChannelToRotationGroup(messageChannelId, targetGroupId);
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error ? error.message : t`Failed to move account`,
      });
    }
  };

  const handleToggleGroupActive = async (group: CommunicationRotationGroup) => {
    try {
      await updateRotationGroup({
        id: group.id,
        isActive: !group.isActive,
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

  const handleToggleMemberEnabled = async (
    memberId: string,
    isEnabled: boolean,
  ) => {
    try {
      await toggleRotationGroupMemberEnabled(memberId, isEnabled);
    } catch (error) {
      enqueueToast({
        status: 'error',
        children:
          error instanceof Error
            ? error.message
            : t`Failed to update account status`,
      });
    }
  };

  const renderGroupMoveSelect = (
    messageChannelId: string,
    currentGroupId: string | null,
  ) => {
    if (rotationGroups.length === 0) {
      return null;
    }

    return (
      <StyledGroupSelect
        aria-label={t`Move account to rotation group`}
        value={currentGroupId ?? '__ungrouped__'}
        disabled={movingChannel}
        onClick={(event) => event.stopPropagation()}
        onChange={(event) => {
          event.stopPropagation();
          void handleGroupSelectChange(messageChannelId, event.target.value);
        }}
      >
        <option value="__ungrouped__">{t`Ungrouped`}</option>
        {rotationGroups.map((groupOption) => (
          <option key={groupOption.id} value={groupOption.id}>
            {groupOption.name}
          </option>
        ))}
      </StyledGroupSelect>
    );
  };

  return (
    <Section.Root>
      <Section.Header title={title} description={description} />
      {isDefined(firstDegradedGroup) && (
        <StyledBannerWrapper>
          <Callout
            status="warning"
            fullWidth
            title={
              degradedGroups.length === 1
                ? t`Rotation group "${firstDegradedGroup.name}" needs attention`
                : t`${degradedGroups.length} rotation groups need attention`
            }
            description={
              firstDegradedGroup.activeMemberCount === 0
                ? t`No healthy accounts are available to send. Review account connections or quarantine status.`
                : t`One or more enabled accounts are unhealthy or quarantined.`
            }
            action={
              <Button
                size="sm"
                variant="outline"
                onClick={() => onRotationGroupClick(firstDegradedGroup)}
              >
                {t`Review group`}
              </Button>
            }
          />
        </StyledBannerWrapper>
      )}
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

              const enabledMembers = group.members.filter(
                (member) => member.isEnabled,
              );
              const totalSentToday = enabledMembers.reduce(
                (sum, member) => sum + member.sentToday,
                0,
              );
              const cappedMembers = enabledMembers.filter(
                (member) => member.effectiveDailyCap !== null,
              );
              const totalDailyCap =
                cappedMembers.length > 0
                  ? cappedMembers.reduce(
                      (sum, member) => sum + (member.effectiveDailyCap ?? 0),
                      0,
                    )
                  : null;
              const hasWarningMember = enabledMembers.some(
                (member) => !member.isHealthy || isMemberQuarantined(member),
              );

              return (
                <StyledGroupContainer
                  key={group.id}
                  isDropTarget={dropTargetGroupId === group.id}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (dropTargetGroupId !== group.id) {
                      setDropTargetGroupId(group.id);
                    }
                  }}
                  onDragLeave={(event) => {
                    if (
                      !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                      )
                    ) {
                      setDropTargetGroupId((previous) =>
                        previous === group.id ? null : previous,
                      );
                    }
                  }}
                  onDrop={(event) => void handleDropOnGroup(event, group.id)}
                >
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
                          <Text weight="medium">
                            {group.name} ({group.totalMemberCount})
                          </Text>
                          <Text size="sm" color="tertiary">
                            · {strategyLabel}
                          </Text>
                          {group.autoAddNewChannels && (
                            <Text size="xs" color="tertiary">
                              · {t`Auto-add`}
                            </Text>
                          )}
                          {hasWarningMember && (
                            <IconAlertTriangle
                              size={theme.icon.size.sm}
                              color={theme.color.orange}
                            />
                          )}
                        </StyledGroupTitle>
                      </TableCell>
                      <TableCell align="right">
                        <StyledGroupMeta>
                          {(totalDailyCap !== null || totalSentToday > 0) && (
                            <Text size="xs" color="tertiary">
                              {totalDailyCap !== null
                                ? t`${totalSentToday}/${totalDailyCap} today`
                                : t`${totalSentToday} today`}
                            </Text>
                          )}
                          {!group.isActive ? (
                            <Status color="gray">{t`Paused`}</Status>
                          ) : (
                            <Status
                              color={
                                group.activeMemberCount > 0 ? 'green' : 'red'
                              }
                            >
                              {t`${group.activeMemberCount}/${group.totalMemberCount} active`}
                            </Status>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={updating}
                            aria-label={
                              group.isActive
                                ? t`Pause rotation group`
                                : t`Resume rotation group`
                            }
                            startIcon={
                              group.isActive ? (
                                <IconPlayerPause size={14} />
                              ) : (
                                <IconPlayerPlay size={14} />
                              )
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleToggleGroupActive(group);
                            }}
                          />
                        </StyledGroupMeta>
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
                            {t`No accounts in this group — drag an account here to add it`}
                          </Text>
                        </StyledEmptyGroupRow>
                      ) : (
                        group.members.map((member, memberIndex) => {
                          const channel = channelById.get(
                            member.messageChannelId,
                          );
                          const memberKey = `${group.id}-${member.messageChannelId}`;

                          return (
                            <StyledRowWrapper
                              key={memberKey}
                              clickable={Boolean(
                                channel || onFallbackMemberClick,
                              )}
                              isDragging={
                                draggedChannelId === member.messageChannelId
                              }
                              isDropTarget={dropTargetMemberKey === memberKey}
                              draggable
                              onDragStart={(event) =>
                                handleDragStart(event, member.messageChannelId)
                              }
                              onDragEnd={resetDragState}
                              onDragOver={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                setDropTargetGroupId(group.id);
                                setDropTargetMemberKey(memberKey);
                              }}
                              onDragLeave={() => {
                                setDropTargetMemberKey((previous) =>
                                  previous === memberKey ? null : previous,
                                );
                              }}
                              onDrop={(event) =>
                                void handleDropOnGroup(
                                  event,
                                  group.id,
                                  memberIndex,
                                )
                              }
                            >
                              <TableRow
                                gridAutoColumns={GRID_COLUMNS}
                                onClick={
                                  channel
                                    ? () => onChannelClick(channel)
                                    : onFallbackMemberClick
                                      ? () => onFallbackMemberClick(member)
                                      : undefined
                                }
                              >
                                <TableCell>
                                  <StyledSourceWithHandle>
                                    <StyledDragHandle
                                      title={t`Drag to reorder or move to another group`}
                                    >
                                      <IconGripVertical size={14} />
                                    </StyledDragHandle>
                                    {channel ? (
                                      renderChannelSource(channel)
                                    ) : renderFallbackMemberSource ? (
                                      renderFallbackMemberSource(member)
                                    ) : (
                                      <Text weight="medium">
                                        {member.displayName
                                          ? `${member.displayName} (${member.handle})`
                                          : member.handle}
                                      </Text>
                                    )}
                                  </StyledSourceWithHandle>
                                </TableCell>
                                <TableCell align="right">
                                  <StyledRowActions>
                                    {renderGroupMoveSelect(
                                      member.messageChannelId,
                                      group.id,
                                    )}
                                    <span
                                      onClick={(event) =>
                                        event.stopPropagation()
                                      }
                                    >
                                      <Switch
                                        size="sm"
                                        checked={member.isEnabled}
                                        disabled={togglingMemberEnabled}
                                        onCheckedChange={(checked) =>
                                          void handleToggleMemberEnabled(
                                            member.id,
                                            checked,
                                          )
                                        }
                                      />
                                    </span>
                                    {channel ? (
                                      renderChannelStatus(channel)
                                    ) : renderFallbackMemberStatus ? (
                                      renderFallbackMemberStatus(member)
                                    ) : (
                                      <Status
                                        color={
                                          member.isHealthy ? 'green' : 'red'
                                        }
                                      >
                                        {member.isHealthy
                                          ? t`Active`
                                          : (member.healthReason ??
                                            t`Unhealthy`)}
                                      </Status>
                                    )}
                                  </StyledRowActions>
                                </TableCell>
                                <TableCell
                                  align="right"
                                  color={themeCssVariables.font.color.light}
                                >
                                  {(channel || onFallbackMemberClick) && (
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
                </StyledGroupContainer>
              );
            })}

            {(ungroupedChannels.length > 0 || isDraggingGroupedChannel) && (
              <StyledUngroupedContainer
                isDropTarget={dropTargetGroupId === '__ungrouped__'}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dropTargetGroupId !== '__ungrouped__') {
                    setDropTargetGroupId('__ungrouped__');
                  }
                }}
                onDragLeave={(event) => {
                  if (
                    !event.currentTarget.contains(
                      event.relatedTarget as Node | null,
                    )
                  ) {
                    setDropTargetGroupId((previous) =>
                      previous === '__ungrouped__' ? null : previous,
                    );
                  }
                }}
                onDrop={(event) => void handleDropOnGroup(event, null)}
              >
                {rotationGroups.length > 0 && (
                  <StyledUngroupedHeader>
                    <Text size="xs" weight="semibold" color="tertiary">
                      {t`Ungrouped`}
                    </Text>
                  </StyledUngroupedHeader>
                )}
                {ungroupedChannels.length === 0 ? (
                  <StyledEmptyGroupRow>
                    <Text size="sm" color="tertiary">
                      {t`Drop here to remove from its rotation group`}
                    </Text>
                  </StyledEmptyGroupRow>
                ) : (
                  ungroupedChannels.map((channel) => (
                    <StyledRowWrapper
                      key={channel.id}
                      clickable
                      isDragging={draggedChannelId === channel.id}
                      draggable
                      onDragStart={(event) =>
                        handleDragStart(event, channel.id)
                      }
                      onDragEnd={resetDragState}
                    >
                      <TableRow
                        gridAutoColumns={GRID_COLUMNS}
                        onClick={() => onChannelClick(channel)}
                      >
                        <TableCell>
                          <StyledSourceWithHandle>
                            {rotationGroups.length > 0 && (
                              <StyledDragHandle
                                title={t`Drag into a rotation group`}
                              >
                                <IconGripVertical size={14} />
                              </StyledDragHandle>
                            )}
                            {renderChannelSource(channel)}
                          </StyledSourceWithHandle>
                        </TableCell>
                        <TableCell align="right">
                          <StyledRowActions>
                            {renderGroupMoveSelect(channel.id, null)}
                            {renderChannelStatus(channel)}
                          </StyledRowActions>
                        </TableCell>
                        <TableCell
                          align="right"
                          color={themeCssVariables.font.color.light}
                        >
                          <IconChevronRight size={16} />
                        </TableCell>
                      </TableRow>
                    </StyledRowWrapper>
                  ))
                )}
              </StyledUngroupedContainer>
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
