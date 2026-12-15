import { defineObject, FieldType, NumberDataType } from 'twenty-sdk/define';

import {
  FIELD_DATA_CATEGORY_OPTIONS,
  STRATEGY_OPTIONS,
} from 'src/constants/select-options';
import {
  AUDIT_FIELD_IDS,
  AUDIT_OBJECT_ID,
} from 'src/constants/universal-identifiers';

const scoreField = (
  universalIdentifier: string,
  name: string,
  label: string,
  description: string,
) => ({
  universalIdentifier,
  type: FieldType.NUMBER as const,
  name,
  label,
  description,
  icon: 'IconGauge',
  universalSettings: { dataType: NumberDataType.INT, decimals: 0 },
});

export default defineObject({
  universalIdentifier: AUDIT_OBJECT_ID,
  nameSingular: 'lighthouseAudit',
  namePlural: 'lighthouseAudits',
  labelSingular: 'Lighthouse Audit',
  labelPlural: 'Lighthouse Audits',
  description:
    'Lighthouse results for a company website: scores, Core Web Vitals, fixes and outreach talking points.',
  icon: 'IconGauge',
  labelIdentifierFieldMetadataUniversalIdentifier: AUDIT_FIELD_IDS.name,
  fields: [
    {
      universalIdentifier: AUDIT_FIELD_IDS.name,
      type: FieldType.TEXT,
      name: 'name',
      label: 'Name',
      description: 'Website and device of the audit.',
      icon: 'IconAbc',
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.url,
      type: FieldType.TEXT,
      name: 'url',
      label: 'URL',
      description: 'Page Lighthouse audited, after redirects.',
      icon: 'IconLink',
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.strategy,
      type: FieldType.SELECT,
      name: 'strategy',
      label: 'Device',
      description: 'Device Lighthouse emulated.',
      icon: 'IconDeviceMobile',
      defaultValue: "'MOBILE'",
      options: [...STRATEGY_OPTIONS],
    },
    scoreField(
      AUDIT_FIELD_IDS.performanceScore,
      'performanceScore',
      'Performance',
      'Lighthouse performance score (0-100).',
    ),
    scoreField(
      AUDIT_FIELD_IDS.accessibilityScore,
      'accessibilityScore',
      'Accessibility',
      'Lighthouse accessibility score (0-100).',
    ),
    scoreField(
      AUDIT_FIELD_IDS.bestPracticesScore,
      'bestPracticesScore',
      'Best practices',
      'Lighthouse best practices score (0-100).',
    ),
    scoreField(
      AUDIT_FIELD_IDS.seoScore,
      'seoScore',
      'SEO',
      'Lighthouse SEO score (0-100).',
    ),
    {
      universalIdentifier: AUDIT_FIELD_IDS.lcpSeconds,
      type: FieldType.NUMBER,
      name: 'lcpSeconds',
      label: 'LCP (s)',
      description:
        'Largest Contentful Paint in seconds. Good is 2.5 s or less.',
      icon: 'IconClock',
      universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.cls,
      type: FieldType.NUMBER,
      name: 'cls',
      label: 'CLS',
      description: 'Cumulative Layout Shift. Good is 0.1 or less.',
      icon: 'IconLayout',
      universalSettings: { dataType: NumberDataType.FLOAT, decimals: 3 },
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.tbtMs,
      type: FieldType.NUMBER,
      name: 'tbtMs',
      label: 'TBT (ms)',
      description:
        'Total Blocking Time in milliseconds. Good is 200 ms or less.',
      icon: 'IconHourglass',
      universalSettings: { dataType: NumberDataType.INT, decimals: 0 },
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.fcpSeconds,
      type: FieldType.NUMBER,
      name: 'fcpSeconds',
      label: 'FCP (s)',
      description: 'First Contentful Paint in seconds.',
      icon: 'IconClock',
      universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.speedIndexSeconds,
      type: FieldType.NUMBER,
      name: 'speedIndexSeconds',
      label: 'Speed Index (s)',
      description: 'How quickly the page visibly fills in, in seconds.',
      icon: 'IconClock',
      universalSettings: { dataType: NumberDataType.FLOAT, decimals: 1 },
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.fieldDataCategory,
      type: FieldType.SELECT,
      name: 'fieldDataCategory',
      label: 'Real-user speed',
      description:
        'Chrome UX Report rating from real visitors, when Google has enough data.',
      icon: 'IconUsers',
      defaultValue: "'NO_DATA'",
      options: [...FIELD_DATA_CATEGORY_OPTIONS],
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.insights,
      type: FieldType.TEXT,
      name: 'insights',
      label: 'Talking points',
      description: 'Outreach-ready findings from the audit.',
      icon: 'IconBulb',
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.findings,
      type: FieldType.RAW_JSON,
      name: 'findings',
      label: 'Findings',
      description: 'Top fixes and failing checks from the audit.',
      icon: 'IconListDetails',
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.lighthouseVersion,
      type: FieldType.TEXT,
      name: 'lighthouseVersion',
      label: 'Lighthouse version',
      description: 'Lighthouse version that produced the audit.',
      icon: 'IconTag',
    },
    {
      universalIdentifier: AUDIT_FIELD_IDS.auditedAt,
      type: FieldType.DATE_TIME,
      name: 'auditedAt',
      label: 'Audited',
      description: 'When the audit ran.',
      icon: 'IconCalendarEvent',
    },
  ],
});
