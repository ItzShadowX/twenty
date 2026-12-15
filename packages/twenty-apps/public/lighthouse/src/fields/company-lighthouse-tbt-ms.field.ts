import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.tbtMs,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'lighthouseTbtMs',
  label: 'Lighthouse TBT (ms)',
  description:
    'Total Blocking Time from the latest audit, in milliseconds. Good is 200 ms or less.',
  icon: 'IconHourglass',
  universalSettings: { dataType: NumberDataType.INT, decimals: 0 },
});
