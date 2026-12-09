import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { useMemo } from 'react';
import {
  CommunicationChannelKind,
  CommunicationRotationStrategy,
  ConnectedAccountProvider,
  MessageChannelType,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { Section } from 'twenty-ui/components/layout';
import {
  IconChevronDown,
  IconChevronUp,
  IconPlus,
  IconTrash,
} from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import {
  Button,
  Switch,
  type SelectOption,
} from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { type MessageChannel } from '@/accounts/types/MessageChannel';
import { useMyMessageChannels } from '@/settings/accounts/hooks/useMyMessageChannels';
import { type CommunicationRotationGroupMember } from '@/settings/workspace/rotation-groups/types/CommunicationRotationGroup';
import { Select } from '@/ui/input/components/Select';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';

export type RotationGroupMemberDraft = {
  messageChannelId: string;
  dailySendCapOverride: number | null;
  isEnabled: boolean;
};

export type RotationGroupFormState = {
  name: string;
  description: string;
  strategy: CommunicationRotationStrategy;
  stickyPerRecipient: boolean;
  failoverEnabled: boolean;
  isActive: boolean;
  members: RotationGroupMemberDraft[];
};

const StyledFieldGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
`;

const StyledSwitchRow = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  justify-content: space-between;
  gap: ${themeCssVariables.spacing[3]};
  padding: ${themeCssVariables.spacing[3]} ${themeCssVariables.spacing[4]};

  &:last-child {
    border-bottom: none;
  }
`;

const StyledSwitchText = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledMemberRow = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};

  &:last-child {
    border-bottom: none;
  }
`;

const StyledMemberInfo = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[0.5]};
  min-width: 0;
`;

const StyledMemberTitleRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledMemberActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[1.5]};
`;

const StyledCapInputWrapper = styled.div`
  width: 96px;
`;

const StyledAddMemberRow = styled.div`
  align-items: flex-end;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  margin-top: ${themeCssVariables.spacing[3]};
`;

const StyledEmptyState = styled.div`
  padding: ${themeCssVariables.spacing[4]};
`;

const isCompatibleChannel = (
  channel: MessageChannel,
  channelKind: CommunicationChannelKind,
): boolean => {
  if (channelKind === CommunicationChannelKind.EMAIL) {
    return (
      channel.type === MessageChannelType.EMAIL_GROUP ||
      channel.type === MessageChannelType.EMAIL
    );
  }

  if (channelKind === CommunicationChannelKind.LINKEDIN) {
    return (
      channel.type === MessageChannelType.APP &&
      channel.connectedAccount?.provider === ConnectedAccountProvider.LINKEDIN
    );
  }

  return false;
};

type SettingsCommunicationRotationGroupFormProps = {
  channelKind: CommunicationChannelKind;
  value: RotationGroupFormState;
  onChange: (next: RotationGroupFormState) => void;
  existingMembersByChannelId?: Record<string, CommunicationRotationGroupMember>;
  disabled?: boolean;
  showActiveToggle?: boolean;
};

export const SettingsCommunicationRotationGroupForm = ({
  channelKind,
  value,
  onChange,
  existingMembersByChannelId,
  disabled = false,
  showActiveToggle = false,
}: SettingsCommunicationRotationGroupFormProps) => {
  const { t } = useLingui();
  const { channels } = useMyMessageChannels();

  const compatibleChannels = useMemo(
    () =>
      channels.filter((channel) => isCompatibleChannel(channel, channelKind)),
    [channels, channelKind],
  );

  const channelById = useMemo(
    () => new Map(compatibleChannels.map((channel) => [channel.id, channel])),
    [compatibleChannels],
  );

  const selectedIds = useMemo(
    () => new Set(value.members.map((member) => member.messageChannelId)),
    [value.members],
  );

  const availableOptions: SelectOption<string>[] = useMemo(() => {
    const remaining = compatibleChannels
      .filter((channel) => !selectedIds.has(channel.id))
      .map((channel) => {
        const handle = channel.connectedAccount?.handle ?? channel.handle;
        const typeSuffix =
          channelKind === CommunicationChannelKind.EMAIL
            ? channel.type === MessageChannelType.EMAIL_GROUP
              ? t`Shared SMTP`
              : t`Personal`
            : t`LinkedIn`;

        return {
          label: `${channel.displayName ? `${channel.displayName} (${handle})` : handle} · ${typeSuffix}`,
          value: channel.id,
        };
      });

    return [
      {
        label:
          remaining.length > 0
            ? t`Add an account to this group...`
            : t`All compatible accounts added`,
        value: '',
      },
      ...remaining,
    ];
  }, [compatibleChannels, selectedIds, channelKind, t]);

  const strategyOptions: SelectOption<CommunicationRotationStrategy>[] = [
    {
      label: t`Round robin`,
      value: CommunicationRotationStrategy.ROUND_ROBIN,
    },
    {
      label: t`Least used today (capacity-aware)`,
      value: CommunicationRotationStrategy.LEAST_USED_TODAY,
    },
  ];

  const handleAddMember = (messageChannelId: string) => {
    if (!messageChannelId || selectedIds.has(messageChannelId)) {
      return;
    }

    onChange({
      ...value,
      members: [
        ...value.members,
        {
          messageChannelId,
          dailySendCapOverride: null,
          isEnabled: true,
        },
      ],
    });
  };

  const handleRemoveMember = (messageChannelId: string) => {
    onChange({
      ...value,
      members: value.members.filter(
        (member) => member.messageChannelId !== messageChannelId,
      ),
    });
  };

  const handleMoveMember = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;

    if (targetIndex < 0 || targetIndex >= value.members.length) {
      return;
    }

    const reordered = [...value.members];
    const [moved] = reordered.splice(index, 1);

    reordered.splice(targetIndex, 0, moved);
    onChange({ ...value, members: reordered });
  };

  const handleUpdateMember = (
    messageChannelId: string,
    patch: Partial<RotationGroupMemberDraft>,
  ) => {
    onChange({
      ...value,
      members: value.members.map((member) =>
        member.messageChannelId === messageChannelId
          ? { ...member, ...patch }
          : member,
      ),
    });
  };

  return (
    <>
      <Section.Root>
        <Section.Header
          title={t`General`}
          description={t`Name and rotation strategy for this account pool`}
        />
        <StyledFieldGroup>
          <SettingsTextInput
            instanceId="rotation-group-name"
            label={t`Group name`}
            placeholder={
              channelKind === CommunicationChannelKind.EMAIL
                ? t`e.g. Outbound Sales Inboxes`
                : t`e.g. SDR LinkedIn Accounts`
            }
            value={value.name}
            onChange={(name) => onChange({ ...value, name })}
            disabled={disabled}
            fullWidth
          />
          <SettingsTextInput
            instanceId="rotation-group-description"
            label={t`Description (optional)`}
            placeholder={t`Internal notes about when to use this rotation group`}
            value={value.description}
            onChange={(description) => onChange({ ...value, description })}
            disabled={disabled}
            fullWidth
          />
          <Select
            dropdownId="rotation-group-strategy"
            label={t`Rotation strategy`}
            value={value.strategy}
            options={strategyOptions}
            onChange={(strategy) => onChange({ ...value, strategy })}
            disabled={disabled}
            fullWidth
            dropdownWidth={GenericDropdownContentWidth.ExtraLarge}
          />
        </StyledFieldGroup>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Behavior`}
          description={t`Control recipient stickiness and automatic failover when an account is unavailable`}
        />
        <Card.Root>
          <StyledSwitchRow>
            <StyledSwitchText>
              <Text weight="medium">{t`Sticky per recipient`}</Text>
              <Text size="sm" color="secondary">
                {t`Keep follow-ups and multi-step sequences on the same sender account for each recipient`}
              </Text>
            </StyledSwitchText>
            <Switch
              checked={value.stickyPerRecipient}
              onCheckedChange={(stickyPerRecipient) =>
                onChange({ ...value, stickyPerRecipient })
              }
              disabled={disabled}
            />
          </StyledSwitchRow>
          <StyledSwitchRow>
            <StyledSwitchText>
              <Text weight="medium">{t`Automatic failover`}</Text>
              <Text size="sm" color="secondary">
                {t`Automatically skip accounts that are paused, disconnected, or over daily limits`}
              </Text>
            </StyledSwitchText>
            <Switch
              checked={value.failoverEnabled}
              onCheckedChange={(failoverEnabled) =>
                onChange({ ...value, failoverEnabled })
              }
              disabled={disabled}
            />
          </StyledSwitchRow>
          {showActiveToggle && (
            <StyledSwitchRow>
              <StyledSwitchText>
                <Text weight="medium">{t`Group active`}</Text>
                <Text size="sm" color="secondary">
                  {t`Pause this group to temporarily stop new sends from using it`}
                </Text>
              </StyledSwitchText>
              <Switch
                checked={value.isActive}
                onCheckedChange={(isActive) => onChange({ ...value, isActive })}
                disabled={disabled}
              />
            </StyledSwitchRow>
          )}
        </Card.Root>
      </Section.Root>

      <Section.Root>
        <Section.Header
          title={t`Accounts in rotation`}
          description={
            channelKind === CommunicationChannelKind.EMAIL
              ? t`Mix shared workspace email channels and personal connected accounts. Order applies to round-robin rotation.`
              : t`Select LinkedIn accounts to include in this rotation pool. LinkedIn safety limits remain enforced per account.`
          }
        />
        <Card.Root>
          {value.members.length === 0 ? (
            <StyledEmptyState>
              <Text color="secondary">
                {t`No accounts added yet. Select an account below to add it to this rotation group.`}
              </Text>
            </StyledEmptyState>
          ) : (
            value.members.map((member, index) => {
              const channel = channelById.get(member.messageChannelId);
              const existingStats =
                existingMembersByChannelId?.[member.messageChannelId];
              const handle =
                existingStats?.handle ??
                channel?.connectedAccount?.handle ??
                channel?.handle ??
                member.messageChannelId;
              const displayName =
                existingStats?.displayName ?? channel?.displayName ?? null;
              const channelType =
                existingStats?.channelType ?? channel?.type;
              const typeLabel =
                channelKind === CommunicationChannelKind.EMAIL
                  ? channelType === MessageChannelType.EMAIL_GROUP
                    ? t`Shared SMTP`
                    : t`Personal`
                  : t`LinkedIn`;

              return (
                <StyledMemberRow key={member.messageChannelId}>
                  <StyledMemberInfo>
                    <StyledMemberTitleRow>
                      <Text weight="medium">
                        {displayName ? `${displayName} (${handle})` : handle}
                      </Text>
                      <Status color="gray">{typeLabel}</Status>
                      {isDefined(existingStats) && !existingStats.isHealthy && (
                        <Status color="red">
                          {existingStats.healthReason ?? t`Unhealthy`}
                        </Status>
                      )}
                    </StyledMemberTitleRow>
                    {isDefined(existingStats) && (
                      <Text size="sm" color="tertiary">
                        {isDefined(existingStats.effectiveDailyCap)
                          ? t`${existingStats.sentToday} / ${existingStats.effectiveDailyCap} sent today`
                          : t`${existingStats.sentToday} sent today`}
                      </Text>
                    )}
                  </StyledMemberInfo>
                  <StyledMemberActions>
                    <StyledCapInputWrapper>
                      <SettingsTextInput
                        instanceId={`rotation-cap-${member.messageChannelId}`}
                        placeholder={t`Daily cap`}
                        value={
                          isDefined(member.dailySendCapOverride)
                            ? String(member.dailySendCapOverride)
                            : ''
                        }
                        onChange={(raw) => {
                          const trimmed = raw.trim();
                          const parsed = Number.parseInt(trimmed, 10);

                          handleUpdateMember(member.messageChannelId, {
                            dailySendCapOverride:
                              trimmed.length > 0 &&
                              Number.isInteger(parsed) &&
                              parsed > 0
                                ? parsed
                                : null,
                          });
                        }}
                        disabled={disabled}
                        fullWidth
                      />
                    </StyledCapInputWrapper>
                    <Switch
                      checked={member.isEnabled}
                      onCheckedChange={(isEnabled) =>
                        handleUpdateMember(member.messageChannelId, {
                          isEnabled,
                        })
                      }
                      disabled={disabled}
                    />
                    <Button
                      startIcon={<IconChevronUp />}
                      size="sm"
                      variant="ghost"
                      aria-label={t`Move up`}
                      disabled={disabled || index === 0}
                      onClick={() => handleMoveMember(index, -1)}
                    />
                    <Button
                      startIcon={<IconChevronDown />}
                      size="sm"
                      variant="ghost"
                      aria-label={t`Move down`}
                      disabled={disabled || index === value.members.length - 1}
                      onClick={() => handleMoveMember(index, 1)}
                    />
                    <Button
                      startIcon={<IconTrash />}
                      size="sm"
                      variant="ghost"
                      aria-label={t`Remove account`}
                      disabled={disabled}
                      onClick={() =>
                        handleRemoveMember(member.messageChannelId)
                      }
                    />
                  </StyledMemberActions>
                </StyledMemberRow>
              );
            })
          )}
        </Card.Root>

        <StyledAddMemberRow>
          <Select
            dropdownId="rotation-group-add-member"
            value=""
            options={availableOptions}
            onChange={handleAddMember}
            disabled={disabled || availableOptions.length <= 1}
            fullWidth
            dropdownWidth={GenericDropdownContentWidth.ExtraLarge}
          />
          <Button
            startIcon={<IconPlus />}
            variant="outline"
            size="sm"
            disabled
          >
            {t`${value.members.length} selected`}
          </Button>
        </StyledAddMemberRow>
      </Section.Root>
    </>
  );
};
