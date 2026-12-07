import { styled } from '@linaria/react';
import { useLingui } from '@lingui/react/macro';
import { isDefined } from 'twenty-shared/utils';
import { Status } from 'twenty-ui/primitives/data-display';
import { Tooltip } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

const StyledStatusWrapper = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
`;

const StyledUsageText = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
  white-space: nowrap;
`;

type SettingsWorkspaceLinkedInStatusCellProps = {
  item: LinkedInChannel;
};

export const SettingsWorkspaceLinkedInStatusCell = ({
  item,
}: SettingsWorkspaceLinkedInStatusCellProps) => {
  const { t } = useLingui();
  const isWarmingUp =
    item.isWarmupEnabled && item.effectiveDailySendLimit < item.dailySendLimit;
  const usageLabel = isWarmingUp
    ? t`${item.dailySendCount}/${item.effectiveDailySendLimit} sent today (warm-up)`
    : t`${item.dailySendCount}/${item.effectiveDailySendLimit} sent today`;

  if (isDefined(item.authFailedAt)) {
    return (
      <StyledStatusWrapper>
        <Tooltip
          content={t`Session paused`}
          description={
            item.authFailedReason ??
            t`LinkedIn returned an authentication or security checkpoint error. Sign in with LinkedIn again to reconnect.`
          }
        >
          <Status color="red">{t`Auth failed`}</Status>
        </Tooltip>
      </StyledStatusWrapper>
    );
  }

  if (!item.isSyncEnabled) {
    return (
      <StyledStatusWrapper>
        <StyledUsageText>{usageLabel}</StyledUsageText>
        <Status color="orange">{t`Paused`}</Status>
      </StyledStatusWrapper>
    );
  }

  return (
    <StyledStatusWrapper>
      <StyledUsageText>{usageLabel}</StyledUsageText>
      <Status color="green">{t`Active`}</Status>
    </StyledStatusWrapper>
  );
};
