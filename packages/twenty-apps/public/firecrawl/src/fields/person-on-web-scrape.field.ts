import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  RELATION_AND_STANDARD_FIELD_IDS,
  WEB_SCRAPE_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: RELATION_AND_STANDARD_FIELD_IDS.personOnWebScrape,
  objectUniversalIdentifier: WEB_SCRAPE_OBJECT_ID,
  type: FieldType.RELATION,
  name: 'person',
  label: 'Person',
  description: 'Person associated with this web scrape or search.',
  icon: 'IconUser',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier:
    RELATION_AND_STANDARD_FIELD_IDS.webScrapesOnPerson,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'personId',
  },
});
