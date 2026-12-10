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

export const StyledListItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[1]};
  min-width: 0;
`;

export const StyledListItemHeader = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${() => themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

export const StyledListItemTitle = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${() => themeCssVariables.spacing[2]};
  min-width: 0;
`;

export const StyledTagList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${() => themeCssVariables.spacing[1]};
`;

export const StyledInlineForm = styled.form`
  align-items: center;
  display: flex;
  gap: ${() => themeCssVariables.spacing[2]};

  > :first-of-type {
    flex: 1;
    min-width: 0;
  }
`;
