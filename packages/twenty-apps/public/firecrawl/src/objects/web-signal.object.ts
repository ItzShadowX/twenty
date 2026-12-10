import { defineObject, FieldType } from 'twenty-sdk/define';

import {
  WEB_SIGNAL_FIELD_IDS,
  WEB_SIGNAL_IMPORTANCE_OPTIONS,
  WEB_SIGNAL_OBJECT_ID,
  WEB_SIGNAL_TYPE_OPTIONS,
} from 'src/constants/universal-identifiers';

export default defineObject({
  universalIdentifier: WEB_SIGNAL_OBJECT_ID,
  nameSingular: 'firecrawlWebSignal',
  namePlural: 'firecrawlWebSignals',
  labelSingular: 'Web Signal',
  labelPlural: 'Web Signals',
  description:
    'Changes and news about companies detected by Firecrawl: pricing, hiring, launches, funding and more.',
  icon: 'IconBolt',
  labelIdentifierFieldMetadataUniversalIdentifier: WEB_SIGNAL_FIELD_IDS.name,
  fields: [
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.name,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Title',
      description: 'Headline of the signal.',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.signalType,
      type: FieldType.SELECT,
      name: 'signalType',
      label: 'Type',
      description: 'Kind of change or news.',
      icon: 'IconCategory',
      defaultValue: "'CONTENT_CHANGE'",
      options: [...WEB_SIGNAL_TYPE_OPTIONS],
    },
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.importance,
      type: FieldType.SELECT,
      name: 'importance',
      label: 'Importance',
      description: 'How much the signal matters for sales follow-up.',
      icon: 'IconFlag',
      defaultValue: "'LOW'",
      options: [...WEB_SIGNAL_IMPORTANCE_OPTIONS],
    },
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.summary,
      type: FieldType.TEXT,
      name: 'summary',
      label: 'Summary',
      description: 'What changed or happened.',
      icon: 'IconNotes',
    },
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.details,
      type: FieldType.TEXT,
      name: 'details',
      label: 'Details',
      description: 'Changed lines or the source excerpt.',
      icon: 'IconFileText',
    },
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.sourceUrl,
      type: FieldType.TEXT,
      name: 'sourceUrl',
      label: 'Source URL',
      description: 'Page or article where the signal was found.',
      icon: 'IconLink',
    },
    {
      universalIdentifier: WEB_SIGNAL_FIELD_IDS.detectedAt,
      type: FieldType.DATE_TIME,
      name: 'detectedAt',
      label: 'Detected',
      description: 'When the signal was detected.',
      icon: 'IconCalendarEvent',
    },
  ],
});
