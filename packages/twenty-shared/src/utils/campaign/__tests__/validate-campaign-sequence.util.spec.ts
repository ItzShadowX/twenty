import {
  buildDefaultCampaignSendingSchedule,
  convertLegacyDraftToOneStepSequence,
  formatCampaignStepDelayLabel,
  getCampaignStepAncestors,
  getCampaignStepOutgoingStepIds,
} from '@/utils/campaign/build-default-campaign-sequence.util';
import {
  validateCampaignSendingSchedule,
  validateCampaignSequence,
} from '@/utils/campaign/validate-campaign-sequence.util';
import { type CampaignSequenceDefinition } from '@/types/CampaignSequence';

describe('validateCampaignSequence', () => {
  const buildExampleSequence = (): CampaignSequenceDefinition => ({
    schemaVersion: 1,
    entryStepId: 'step-email',
    steps: [
      {
        id: 'step-email',
        type: 'SEND_EMAIL',
        name: 'Initial Email',
        position: { x: 0, y: 0 },
        delayBefore: { mode: 'IMMEDIATE' },
        nextStepIds: ['step-condition'],
        settings: {
          senderType: 'EMAIL_GROUP',
          fromAddress: 'outreach@acme.com',
          subject: 'Hello {{firstName}}',
          bodyTemplate: '{"type":"doc","content":[]}',
          trackOpens: true,
          trackClicks: true,
        },
      },
      {
        id: 'step-condition',
        type: 'CONDITION',
        name: 'Email Opened?',
        position: { x: 0, y: 150 },
        delayBefore: {
          mode: 'DURATION',
          days: 2,
          hours: 0,
          minutes: 0,
          countBusinessDaysOnly: false,
        },
        nextStepIds: [],
        settings: {
          branches: [
            {
              id: 'branch-opened',
              label: 'Opened',
              predicate: { kind: 'EMAIL_OPENED', targetStepId: 'step-email' },
              nextStepIds: ['step-li-connect'],
            },
            {
              id: 'branch-else',
              label: 'Else',
              predicate: { kind: 'ELSE' },
              nextStepIds: [],
            },
          ],
        },
      },
      {
        id: 'step-li-connect',
        type: 'SEND_LINKEDIN_CONNECTION',
        name: 'LinkedIn Connection',
        position: { x: -100, y: 300 },
        delayBefore: { mode: 'IMMEDIATE' },
        nextStepIds: ['step-li-dm'],
        settings: {
          messageChannelId: '11111111-1111-1111-1111-111111111111',
          noteTemplate: 'Saw you read my note!',
          ifAlreadyConnected: 'CONTINUE',
        },
      },
      {
        id: 'step-li-dm',
        type: 'SEND_LINKEDIN_DM',
        name: 'LinkedIn Message',
        position: { x: -100, y: 450 },
        delayBefore: {
          mode: 'DURATION',
          days: 2,
          hours: 0,
          minutes: 0,
          countBusinessDaysOnly: false,
        },
        nextStepIds: [],
        settings: {
          messageChannelId: '11111111-1111-1111-1111-111111111111',
          bodyTemplate: 'Following up on LinkedIn!',
          ifNotConnected: 'SKIP_STEP',
        },
      },
    ],
  });

  it('validates the multi-step email -> LinkedIn example sequence', () => {
    const sequence = buildExampleSequence();

    expect(
      validateCampaignSequence({ sequence, requireExecutableSteps: true }),
    ).toEqual([]);
    expect(
      getCampaignStepAncestors({ sequence, stepId: 'step-li-dm' }).map(
        (step) => step.id,
      ),
    ).toEqual(['step-email', 'step-condition', 'step-li-connect']);
  });

  it('rejects a step followed by several steps', () => {
    const sequence = buildExampleSequence();

    sequence.steps[0]!.nextStepIds = ['step-condition', 'step-li-dm'];

    expect(
      validateCampaignSequence({ sequence }).map((issue) => issue.code),
    ).toContain('PARALLEL_STEPS_NOT_SUPPORTED');
  });

  it('detects cycles in the sequence graph', () => {
    const sequence = buildExampleSequence();

    sequence.steps[3]!.nextStepIds = ['step-email'];

    const issues = validateCampaignSequence({ sequence });

    expect(issues.some((issue) => issue.code === 'CYCLE_DETECTED')).toBe(true);
  });

  it('rejects condition referencing non-ancestor email step', () => {
    const sequence = buildExampleSequence();

    const conditionStep = sequence.steps[1];

    if (conditionStep?.type === 'CONDITION') {
      conditionStep.settings.branches[0]!.predicate = {
        kind: 'EMAIL_OPENED',
        targetStepId: 'step-li-dm',
      };
    }

    const issues = validateCampaignSequence({ sequence });

    expect(
      issues.some((issue) => issue.code === 'INVALID_CONDITION_TARGET_STEP'),
    ).toBe(true);
  });

  it('validates sending schedules and catches invalid ranges', () => {
    const valid = buildDefaultCampaignSendingSchedule('America/New_York');

    expect(validateCampaignSendingSchedule(valid)).toEqual([]);

    const invalid = {
      ...valid,
      windows: [
        { daysOfWeek: [1] as [1], startTime: '17:00', endTime: '09:00' },
      ],
    };

    expect(
      validateCampaignSendingSchedule(invalid).some(
        (issue) => issue.code === 'INVALID_WINDOW_TIME_RANGE',
      ),
    ).toBe(true);
  });

  it('converts legacy email and LinkedIn drafts into 1-step sequences', () => {
    const emailSeq = convertLegacyDraftToOneStepSequence({
      fromAddress: 'hi@acme.com',
      subject: 'Welcome',
      bodyTemplate: '{"type":"doc"}',
    });

    expect(emailSeq.steps).toHaveLength(1);
    expect(emailSeq.steps[0]?.type).toBe('SEND_EMAIL');

    const liSeq = convertLegacyDraftToOneStepSequence({
      fromAddress:
        'linkedin+550e8400-e29b-41d4-a716-446655440000@twenty.linkedin',
      bodyTemplate: 'Hey there',
    });

    expect(liSeq.steps).toHaveLength(1);
    expect(liSeq.steps[0]?.type).toBe('SEND_LINKEDIN_DM');
  });

  it('formats delay labels concisely', () => {
    expect(formatCampaignStepDelayLabel({ mode: 'IMMEDIATE' })).toBe(
      'Immediately',
    );
    expect(
      formatCampaignStepDelayLabel({
        mode: 'DURATION',
        days: 2,
        hours: 0,
        minutes: 0,
        countBusinessDaysOnly: true,
      }),
    ).toBe('Wait 2d (biz days)');
  });

  it('returns an empty array when a step is missing nextStepIds', () => {
    const malformedStep = {
      id: 'step-1',
      type: 'SEND_EMAIL',
      name: 'Email',
      position: null,
      delayBefore: { mode: 'IMMEDIATE' },
      settings: {
        senderType: 'EMAIL_GROUP',
        subject: 'Hi',
        bodyTemplate: '',
        trackOpens: true,
        trackClicks: true,
      },
    } as unknown as CampaignSequenceDefinition['steps'][number];

    expect(getCampaignStepOutgoingStepIds(malformedStep)).toEqual([]);
  });
});
