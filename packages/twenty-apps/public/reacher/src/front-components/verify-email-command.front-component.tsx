import { defineFrontComponent } from 'twenty-sdk/define';
import {
  Command,
  useSelectedObjectMetadata,
  useSelectedRecordIds,
} from 'twenty-sdk/front-component';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { requestRecordVerification } from 'src/front-components/utils/request-record-verification';

const VerifyEmailCommand = () => {
  const objectMetadata = useSelectedObjectMetadata();
  const recordIds = useSelectedRecordIds();

  return (
    <Command
      execute={() =>
        requestRecordVerification({
          objectNameSingular: objectMetadata?.nameSingular,
          recordIds,
        })
      }
    />
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.verifyCommandFrontComponent,
  name: 'reacher-verify-email-command',
  description: 'Queues an email verification for the selected records.',
  component: VerifyEmailCommand,
  isHeadless: true,
});
