import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.cls,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'lighthouseCls',
  label: 'Lighthouse CLS',
  description:
    'Cumulative Layout Shift from the latest audit. Good is 0.1 or less.',
  icon: 'IconLayout',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 3 },
});
