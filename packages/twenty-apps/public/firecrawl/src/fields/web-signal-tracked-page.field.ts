import {
  defineField,
  FieldType,
  OnDeleteAction,
  RelationType,
} from 'twenty-sdk/define';

import {
  TRACKED_PAGE_FIELD_IDS,
  TRACKED_PAGE_OBJECT_ID,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: WEB_SIGNAL_FIELD_IDS.trackedPage,
  objectUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
  type: FieldType.RELATION,
  name: 'trackedPage',
  label: 'Tracked page',
  description: 'Tracked page where the change was detected.',
  icon: 'IconEye',
  isNullable: true,
  relationTargetObjectMetadataUniversalIdentifier: TRACKED_PAGE_OBJECT_ID,
  relationTargetFieldMetadataUniversalIdentifier:
    TRACKED_PAGE_FIELD_IDS.webSignals,
  universalSettings: {
    relationType: RelationType.MANY_TO_ONE,
    onDelete: OnDeleteAction.SET_NULL,
    joinColumnName: 'trackedPageId',
  },
});
