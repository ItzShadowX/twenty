import styled from '@emotion/styled';
import { themeCssVariables } from 'twenty-ui/theme';

export const StyledStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[3]};
`;

export const StyledActions = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${() => themeCssVariables.spacing[2]};
`;

export const StyledRow = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${() => themeCssVariables.spacing[2]};
  justify-content: space-between;
  min-width: 0;
`;

export const StyledList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[2]};
  margin: 0;
  padding-left: ${() => themeCssVariables.spacing[4]};
`;
