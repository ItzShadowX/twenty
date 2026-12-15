import {
  defineField,
  FieldType,
  NumberDataType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.pagesCrawled,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.NUMBER,
  name: 'siteonePagesCrawled',
  label: 'SiteOne pages crawled',
  description: 'HTML pages the latest crawl visited.',
  icon: 'IconFiles',
  universalSettings: { dataType: NumberDataType.INT, decimals: 0 },
});
