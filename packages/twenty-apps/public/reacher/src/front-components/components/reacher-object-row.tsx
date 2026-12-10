import { IconBox, IconUser } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';

import { SettingsCardSeparator } from 'src/front-components/components/settings-card-separator';
import { SettingsOptionCardContent } from 'src/front-components/components/settings-option-card-content';
import { type ObjectVerificationSummary } from 'src/types/verification.types';

type ReacherObjectRowProps = {
  object: ObjectVerificationSummary;
  divider: boolean;
};

const describeObject = (object: ObjectVerificationSummary) =>
  object.setupError ??
  `Verifying ${object.emailFields.map((field) => field.label).join(', ')}.`;

export const ReacherObjectRow = ({ object, divider }: ReacherObjectRowProps) => (
  <>
    <SettingsOptionCardContent
      Icon={object.isBuiltIn ? IconUser : IconBox}
      title={object.labelPlural}
      description={describeObject(object)}
    >
      {object.setupError === undefined ? (
        <Status color="green" weight="medium">
          Active
        </Status>
      ) : object.isSetupPending === true ? (
        <Status color="orange" weight="medium">
          Setting up
        </Status>
      ) : (
        <Status color="red" weight="medium">
          Setup failed
        </Status>
      )}
    </SettingsOptionCardContent>
    {divider && <SettingsCardSeparator />}
  </>
);
