import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.brokenLinks,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteoneBrokenLinks',
  label: 'SiteOne broken links',
  description: 'Broken links (4xx) found by the latest crawl.',
  icon: 'IconUnlink',
  universalSettings: { dataType: NumberDataType.INT, decimals: 0 },
});
