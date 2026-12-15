import { defineView } from 'twenty-sdk/define';

import {
  VIEW_AND_NAV_IDS,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.importantWebSignalsView,
  name: 'Important signals',
  objectUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
  icon: 'IconFlag',
  position: 2,
  fields: [
    {
      universalIdentifier: 'eb9e4178-cdce-459e-aeb5-67608ac31c1a',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 280,
    },
    {
      universalIdentifier: '52b1a73c-26e1-472b-934e-3fe31f11b3f8',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.importance,
      position: 1,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '579ebab0-c467-4f18-a346-fc1faa98daf4',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.signalType,
      position: 2,
      isVisible: true,
      size: 150,
    },
    {
      universalIdentifier: '2c128d47-cffa-4c7a-b4af-b55f7e886d68',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.company,
      position: 3,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '5e68ca5f-5dcc-41fc-b06d-698eb0bfbcc3',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.summary,
      position: 4,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '0da6c499-db83-47a6-a5f8-888a26c46131',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.detectedAt,
      position: 5,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '090263c8-e06d-413e-911b-1d8aadb5dbff',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.sourceUrl,
      position: 6,
      isVisible: true,
      size: 220,
    },
  ],
  filters: [
    {
      universalIdentifier: '589725e2-fc10-4287-9786-02267067a1e0',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.importance,
      operand: 'IS',
      value: ['HIGH'],
    },
  ],
  sorts: [
    {
      universalIdentifier: 'e2a61e93-fb35-44df-b0b6-7359fe73efeb',
      fieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.detectedAt,
      direction: 'DESC',
    },
  ],
});
