import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { themeCssVariables } from 'twenty-ui/theme';

import { FirecrawlAutomationSection } from 'src/front-components/components/firecrawl-automation-section';
import { FirecrawlConnectionSection } from 'src/front-components/components/firecrawl-connection-section';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { useFirecrawlHealth } from 'src/front-components/hooks/use-firecrawl-health';

const StyledContainer = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[8]};
  width: 100%;

  button svg {
    pointer-events: none;
  }
`;

export const FirecrawlConnectionSettings = () => {
  const { health, isChecking, checkHealth } = useFirecrawlHealth();

  return (
    <FrontComponentThemeProvider>
      <StyledContainer>
        <FirecrawlConnectionSection
          health={health}
          isChecking={isChecking}
          onCheck={() => void checkHealth()}
        />
        <FirecrawlAutomationSection />
      </StyledContainer>
    </FrontComponentThemeProvider>
  );
};
