import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.webSignals,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.RELATION,
  name: 'firecrawlWebSignals',
  label: 'Web signals',
  description: 'Changes and news about the company detected by Firecrawl.',
  icon: 'IconBolt',
  relationTargetObjectMetadataUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
  relationTargetFieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.company,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
