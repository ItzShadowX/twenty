import { defineTimelineActivityType } from 'twenty-sdk/define';

import {
  TIMELINE_ACTIVITY_TYPE_IDS,
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_OBJECT_ID,
} from 'src/constants/universal-identifiers';

export default defineTimelineActivityType({
  universalIdentifier: TIMELINE_ACTIVITY_TYPE_IDS.webSignalDetected,
  name: 'firecrawlWebSignalDetected',
  label: 'detected a web signal',
  icon: 'IconBolt',
  emit: {
    on: 'linked',
    objectUniversalIdentifier: WEB_SIGNAL_OBJECT_ID,
    through: {
      relationFieldUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.company,
    },
  },
});
