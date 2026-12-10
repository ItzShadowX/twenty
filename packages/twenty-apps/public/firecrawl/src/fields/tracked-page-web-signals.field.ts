import { defineField, FieldType, RelationType } from 'twenty-sdk/define';

import {
  TRACKED_PAGE_FIELD_IDS,
  TRACKED_PAGE_OBJECT_ID,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: TRACKED_PAGE_FIELD_IDS.webSignals,
  objectUniversalIdentifier: TRACKED_PAGE_OBJECT_ID,
  type: FieldType.RELATION,
  name: 'webSignals',
  label: 'Web signals',
  description: 'Signals detected on this page.',
  icon: 'IconBolt',
  relationTargetObjectMetadataUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
  relationTargetFieldMetadataUniversalIdentifier:
    WEB_SIGNAL_FIELD_IDS.trackedPage,
  universalSettings: {
    relationType: RelationType.ONE_TO_MANY,
  },
});
