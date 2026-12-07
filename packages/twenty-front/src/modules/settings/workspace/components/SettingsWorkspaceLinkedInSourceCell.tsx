import { styled } from '@linaria/react';
import { isNonEmptyString } from '@sniptt/guards';
import { IconBrandLinkedin } from 'twenty-ui/icon';
import { OverflowingTextWithTooltip } from 'twenty-ui/primitives/typography';
import { themeCssVariables, useTheme } from 'twenty-ui/theme';

import { type LinkedInChannel } from '@/settings/accounts/types/LinkedInChannel';

const StyledCellContainer = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
`;

const StyledTextColumn = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const StyledPrimaryText = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-weight: ${themeCssVariables.font.weight.medium};
  min-width: 0;
`;

const StyledSecondaryText = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
  min-width: 0;
`;

type SettingsWorkspaceLinkedInSourceCellProps = {
  item: LinkedInChannel;
};

export const SettingsWorkspaceLinkedInSourceCell = ({
  item,
}: SettingsWorkspaceLinkedInSourceCellProps) => {
  const theme = useTheme();
  const primaryLabel = isNonEmptyString(item.displayName)
    ? item.displayName
    : item.handle;
  const secondaryLabel = isNonEmptyString(item.displayName)
    ? item.handle
    : item.proxyHostDisplay
      ? item.proxyHostDisplay
      : null;

  return (
    <StyledCellContainer>
      <IconBrandLinkedin
        size={theme.icon.size.md}
        stroke={theme.icon.stroke.sm}
        color={theme.font.color.secondary}
      />
      <StyledTextColumn>
        <StyledPrimaryText>
          <OverflowingTextWithTooltip text={primaryLabel} />
        </StyledPrimaryText>
        {secondaryLabel ? (
          <StyledSecondaryText>
            <OverflowingTextWithTooltip text={secondaryLabel} />
          </StyledSecondaryText>
        ) : null}
      </StyledTextColumn>
    </StyledCellContainer>
  );
};
