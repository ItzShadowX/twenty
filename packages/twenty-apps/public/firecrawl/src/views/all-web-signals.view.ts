import { defineView } from 'twenty-sdk/define';

import {
  VIEW_AND_NAV_IDS,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.webSignalsView,
  name: 'All Web Signals',
  objectUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
  icon: 'IconBolt',
  position: 0,
  fields: [
    {
      universalIdentifier: VIEW_AND_NAV_IDS.webSignalsViewFieldName,
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 300,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.webSignalsViewFieldType,
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.signalType,
      position: 1,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.webSignalsViewFieldImportance,
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.importance,
      position: 2,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.webSignalsViewFieldCompany,
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.company,
      position: 3,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.webSignalsViewFieldSummary,
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.summary,
      position: 4,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.webSignalsViewFieldDetectedAt,
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.detectedAt,
      position: 5,
      isVisible: true,
      size: 160,
    },
  ],
});
