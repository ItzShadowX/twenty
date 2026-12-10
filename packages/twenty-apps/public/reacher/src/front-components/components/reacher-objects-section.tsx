import styled from '@emotion/styled';
import { Section } from 'twenty-ui/components/layout';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Card } from 'twenty-ui/primitives/surfaces';
import { themeCssVariables } from 'twenty-ui/theme';

import { ReacherObjectRow } from 'src/front-components/components/reacher-object-row';
import { type ObjectVerificationSummary } from 'src/types/verification.types';

const StyledMessage = styled.div`
  color: ${() => themeCssVariables.font.color.secondary};
  font-size: ${() => themeCssVariables.font.size.sm};
  padding: ${() => themeCssVariables.spacing[4]};
`;

type ReacherObjectsSectionProps = {
  objects: ObjectVerificationSummary[] | null;
  error: string | null;
};

export const ReacherObjectsSection = ({
  objects,
  error,
}: ReacherObjectsSectionProps) => (
  <Section.Root>
    <Section.Header
      title="Objects"
      description="Every object with an email field is verified, across all of its email addresses. New objects get the verification fields within five minutes."
    />
    <Card.Root fullWidth>
      {objects === null && error === null && (
        <StyledMessage>
          <Loader />
        </StyledMessage>
      )}
      {error !== null && <StyledMessage>{error}</StyledMessage>}
      {objects?.length === 0 && (
        <StyledMessage>No object has an email field.</StyledMessage>
      )}
      {objects?.map((object, index) => (
        <ReacherObjectRow
          key={object.objectNameSingular}
          object={object}
          divider={index < objects.length - 1}
        />
      ))}
    </Card.Root>
  </Section.Root>
);
