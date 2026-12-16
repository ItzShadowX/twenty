import { defineApplication, FieldType } from 'twenty-sdk/define';

import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
  REACHER_VARIABLE_IDS,
  REACHER_VARIABLE_NAMES,
} from 'src/constants/universal-identifiers';
import { DEFAULT_REACHER_CONFIG } from 'src/utils/get-reacher-config';

export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  logo: 'public/reacher.svg',
  author: 'ItzShadowX',
  category: 'Data',
  websiteUrl: 'https://reacher.email',
  applicationVariables: {
    [REACHER_VARIABLE_NAMES.apiUrl]: {
      universalIdentifier: REACHER_VARIABLE_IDS.apiUrl,
      label: 'Reacher API URL',
      description:
        'URL of your self-hosted Reacher backend, for example http://reacher:8080. Use https://api.reacher.email for the hosted service.',
      type: FieldType.TEXT,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.apiUrl,
    },
    [REACHER_VARIABLE_NAMES.apiToken]: {
      universalIdentifier: REACHER_VARIABLE_IDS.apiToken,
      label: 'Reacher secret',
      description:
        'The RCH__HEADER_SECRET of your self-hosted Reacher, or your hosted API token. Leave empty when your instance has no secret.',
      type: FieldType.TEXT,
      isSecret: true,
    },
    [REACHER_VARIABLE_NAMES.apiVersion]: {
      universalIdentifier: REACHER_VARIABLE_IDS.apiVersion,
      label: 'Reacher API version',
      description:
        'v1 respects the throttle configured on Reacher. Use v0 only for Reacher instances older than 0.10.',
      type: FieldType.SELECT,
      options: [
        { label: 'v1', value: 'v1' },
        { label: 'v0', value: 'v0' },
      ],
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.apiVersion,
    },
    [REACHER_VARIABLE_NAMES.requestTimeoutMs]: {
      universalIdentifier: REACHER_VARIABLE_IDS.requestTimeoutMs,
      label: 'Request timeout (ms)',
      description:
        'How long to wait for one verification (5000-80000). Keep it above the RCH__SMTP_TIMEOUT of your Reacher instance.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.requestTimeoutMs,
    },
    [REACHER_VARIABLE_NAMES.requestsPerMinute]: {
      universalIdentifier: REACHER_VARIABLE_IDS.requestsPerMinute,
      label: 'Verifications per minute',
      description:
        'Queued verifications are spaced evenly to stay under this rate. Match it to the throttle of your Reacher instance. 0 turns pacing off.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.requestsPerMinute,
    },
    [REACHER_VARIABLE_NAMES.dailyLimit]: {
      universalIdentifier: REACHER_VARIABLE_IDS.dailyLimit,
      label: 'Daily verification limit',
      description:
        'Maximum Reacher calls per UTC day. Work over the limit waits for the next day. 0 means no limit.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.dailyLimit,
    },
    [REACHER_VARIABLE_NAMES.verifyOnCreate]: {
      universalIdentifier: REACHER_VARIABLE_IDS.verifyOnCreate,
      label: 'Verify new records',
      description:
        'Verify the email of new People, and of new records on enabled custom objects.',
      type: FieldType.BOOLEAN,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.verifyOnCreate,
    },
    [REACHER_VARIABLE_NAMES.verifyOnEmailChange]: {
      universalIdentifier: REACHER_VARIABLE_IDS.verifyOnEmailChange,
      label: 'Verify changed emails',
      description: 'Verify an email again when it changes on a record.',
      type: FieldType.BOOLEAN,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.verifyOnEmailChange,
    },
    [REACHER_VARIABLE_NAMES.backfillEnabled]: {
      universalIdentifier: REACHER_VARIABLE_IDS.backfillEnabled,
      label: 'Verify existing records',
      description:
        'Gradually verify records that were never checked, within the daily limit.',
      type: FieldType.BOOLEAN,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.backfillEnabled,
    },
    [REACHER_VARIABLE_NAMES.reverifyAfterDays]: {
      universalIdentifier: REACHER_VARIABLE_IDS.reverifyAfterDays,
      label: 'Re-verify after (days)',
      description:
        'Verify emails again once their last check is this old. 0 turns re-verification off.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.reverifyAfterDays,
    },
    [REACHER_VARIABLE_NAMES.freshnessDays]: {
      universalIdentifier: REACHER_VARIABLE_IDS.freshnessDays,
      label: 'Reuse results for (days)',
      description:
        'A result this recent is reused instead of calling Reacher again, including for the same address on another record.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.freshnessDays,
    },
    [REACHER_VARIABLE_NAMES.recordsPerSweep]: {
      universalIdentifier: REACHER_VARIABLE_IDS.recordsPerSweep,
      label: 'Records queued per hourly sweep',
      description:
        'Most records the hourly sweep queues for verification, including ones left pending by an earlier limit.',
      type: FieldType.NUMBER,
      isSecret: false,
      value: DEFAULT_REACHER_CONFIG.recordsPerSweep,
    },
  },
});
