import {
  defineField,
  FieldType,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  RELATION_AND_STANDARD_FIELD_IDS,
  WEB_SCRAPE_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: RELATION_AND_STANDARD_FIELD_IDS.webScrapesOnPerson,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.RELATION,
  name: 'webScrapes',
  label: 'Web Scrapes',
  description: 'Firecrawl web scrapes and searches linked to this person.',
  icon: 'IconFlame',
  relationTargetObjectMetadataUniversalIdentifier: WEB_SCRAPE_OBJECT_ID,
  relationTargetFieldMetadataUniversalIdentifier:
    RELATION_AND_STANDARD_FIELD_IDS.personOnWebScrape,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
