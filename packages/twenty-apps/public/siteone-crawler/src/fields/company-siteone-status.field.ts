import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { COMPANY_STATUS_OPTIONS } from 'src/constants/select-options';
import { COMPANY_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.status,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.SELECT,
  name: 'siteoneStatus',
  label: 'SiteOne status',
  description: 'State of the latest SiteOne crawl.',
  icon: 'IconProgress',
  options: [...COMPANY_STATUS_OPTIONS],
});
