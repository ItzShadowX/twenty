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
  universalIdentifier: RELATION_AND_STANDARD_FIELD_IDS.companyOnWebScrape,
  objectUniversalIdentifier: WEB_SCRAPE_OBJECT_ID,
  type: FieldType.RELATION,
  name: 'company',
  label: 'Company',
  description: 'Company associated with this web scrape.',
  icon: 'IconBuildingSkyscraper',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  relationTargetFieldMetadataUniversalIdentifier:
    RELATION_AND_STANDARD_FIELD_IDS.webScrapesOnCompany,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'companyId',
  },
});
