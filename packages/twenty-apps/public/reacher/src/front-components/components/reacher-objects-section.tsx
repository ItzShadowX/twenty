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
  busyObjectName: string | null;
  onEnable: (object: ObjectVerificationSummary, emailFieldName: string) => void;
  onDisable: (object: ObjectVerificationSummary) => void;
  onRemoveFields: (object: ObjectVerificationSummary) => void;
};

export const ReacherObjectsSection = ({
  objects,
  error,
  busyObjectName,
  onEnable,
  onDisable,
  onRemoveFields,
}: ReacherObjectsSectionProps) => (
  <Section.Root>
    <Section.Header
      title="Objects"
      description="People are always covered. Turning on another object adds the verification fields to it and checks one email field. Turning it off keeps the fields and their values."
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
          isBusy={busyObjectName === object.objectNameSingular}
          divider={index < objects.length - 1}
          onEnable={(emailFieldName) => onEnable(object, emailFieldName)}
          onDisable={() => onDisable(object)}
          onRemoveFields={() => onRemoveFields(object)}
        />
      ))}
    </Card.Root>
  </Section.Root>
);
