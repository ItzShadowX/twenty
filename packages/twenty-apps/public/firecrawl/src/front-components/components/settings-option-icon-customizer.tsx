import styled from '@emotion/styled';
import { type IconComponent } from 'twenty-ui/icon';
import { THEME_COMMON, themeCssVariables } from 'twenty-ui/theme';

const StyledIconContainer = styled.div`
  align-items: center;
  color: ${() => themeCssVariables.IllustrationIcon.color.gray};
  display: inline-flex;
  justify-content: center;
  pointer-events: none;
`;

type SettingsOptionIconCustomizerProps = {
  Icon: IconComponent;
};

// SVG size attributes need numbers, not the var() strings theme tokens resolve to here.
export const SettingsOptionIconCustomizer = ({
  Icon,
}: SettingsOptionIconCustomizerProps) => (
  <StyledIconContainer>
    <Icon
      size={THEME_COMMON.icon.size.lg}
      stroke={THEME_COMMON.icon.stroke.md}
    />
  </StyledIconContainer>
);
