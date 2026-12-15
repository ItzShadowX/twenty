import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.lcpSeconds,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'lighthouseLcpSeconds',
  label: 'Lighthouse LCP (s)',
  description:
    'Largest Contentful Paint from the latest audit, in seconds. Good is 2.5 s or less.',
  icon: 'IconClock',
  universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
});
