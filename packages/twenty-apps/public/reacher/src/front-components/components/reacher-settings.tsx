import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { themeCssVariables } from 'twenty-ui/theme';

import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { ReacherConnectionSection } from 'src/front-components/components/reacher-connection-section';
import { ReacherObjectsSection } from 'src/front-components/components/reacher-objects-section';
import { ReacherVerificationSection } from 'src/front-components/components/reacher-verification-section';
import { useReacherSettings } from 'src/front-components/hooks/use-reacher-settings';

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

export const ReacherSettings = () => {
  const {
    health,
    isChecking,
    checkHealth,
    objects,
    objectsError,
    busyObjectName,
    enableObject,
    disableObject,
    removeFields,
  } = useReacherSettings();

  return (
    <FrontComponentThemeProvider>
      <StyledContainer>
        <ReacherConnectionSection
          health={health}
          isChecking={isChecking}
          onCheck={() => void checkHealth()}
        />
        <ReacherVerificationSection />
        <ReacherObjectsSection
          objects={objects}
          error={objectsError}
          busyObjectName={busyObjectName}
          onEnable={(object, emailFieldName) =>
            void enableObject(object, emailFieldName)
          }
          onDisable={(object) => void disableObject(object)}
          onRemoveFields={(object) => void removeFields(object)}
        />
      </StyledContainer>
    </FrontComponentThemeProvider>
  );
};
