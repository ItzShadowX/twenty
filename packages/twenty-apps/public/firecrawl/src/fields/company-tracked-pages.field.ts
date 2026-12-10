import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  TRACKED_PAGE_FIELD_IDS,
  TRACKED_PAGE_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.trackedPages,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.RELATION,
  name: 'firecrawlTrackedPages',
  label: 'Tracked pages',
  description: 'Company pages Firecrawl checks for changes.',
  icon: 'IconEye',
  relationTargetObjectMetadataUniversalIdentifier: TRACKED_PAGE_OBJECT_ID,
  relationTargetFieldMetadataUniversalIdentifier:
    TRACKED_PAGE_FIELD_IDS.company,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
