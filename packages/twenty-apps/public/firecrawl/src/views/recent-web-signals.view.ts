import { defineView } from 'twenty-sdk/define';

import {
  VIEW_AND_NAV_IDS,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.webSignalsView,
  name: 'Recent signals',
  objectUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
  icon: 'IconBolt',
  position: 1,
  fields: [
    {
      universalIdentifier: '5b089352-2003-4dea-bb81-0656f8930f53',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: 'ba8a9170-61db-4f3a-a481-45af4bbffe8b',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.importance,
      position: 1,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: 'e03f9f06-b203-4130-b88f-498468936aeb',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.signalType,
      position: 2,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '5ffd706b-cbf0-4af1-a9fd-8f486cd051cf',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.company,
      position: 3,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '5c7e3728-fd04-4aed-8fb3-137215f8369a',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.summary,
      position: 4,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: 'b6aaf639-e38b-4f09-95db-f8856b6c6268',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.detectedAt,
      position: 5,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: 'a52719e9-5b61-41d4-b920-fe0bbcc036ac',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.sourceUrl,
      position: 6,
      isVisible: true,
      size: 220,
    },
  ],
  sorts: [
    {
      universalIdentifier: 'fb6b0e6b-8693-4071-8c85-396f5515513f',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.detectedAt,
      direction: 'DESC',
    },
  ],
});
