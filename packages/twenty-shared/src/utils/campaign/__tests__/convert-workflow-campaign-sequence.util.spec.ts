import { validateCampaignSequence } from '@/utils/campaign/validate-campaign-sequence.util';
import {
  convertCampaignSequenceToWorkflowVersionContent,
  convertWorkflowVersionToCampaignSequence,
  findUnsupportedCampaignWorkflowSteps,
} from '@/utils/campaign/convert-workflow-campaign-sequence.util';
import { type CampaignSequenceDefinition } from '@/types';

describe('convertWorkflowVersionToCampaignSequence', () => {
  it('round-trips a multi-step email -> condition -> LinkedIn sequence', () => {
    const original: CampaignSequenceDefinition = {
      schemaVersion: 1,
      entryStepId: 'step-email-1',
      steps: [
        {
          id: 'step-email-1',
          type: 'SEND_EMAIL',
          name: 'Intro Email',
          position: { x: 0, y: 160 },
          delayBefore: { mode: 'IMMEDIATE' },
          nextStepIds: ['step-cond-1'],
          settings: {
            senderType: 'EMAIL_GROUP',
            fromAddress: 'outreach@acme.com',
            connectedAccountId: null,
            unsubscribeTopicId: null,
            replyToPreviousStepId: null,
            subject: 'Hi {{person.firstName}}',
            bodyTemplate: '<p>Quick question</p>',
            trackOpens: true,
            trackClicks: true,
          },
        },
        {
          id: 'step-cond-1',
          type: 'CONDITION',
          name: 'Opened Email?',
          position: { x: 0, y: 320 },
          delayBefore: {
            mode: 'DURATION',
            days: 2,
            hours: 0,
            minutes: 0,
            countBusinessDaysOnly: true,
          },
          nextStepIds: [],
          settings: {
            branches: [
              {
                id: 'branch-if',
                label: 'Opened',
                predicate: {
                  kind: 'EMAIL_OPENED',
                  targetStepId: 'step-email-1',
                },
                nextStepIds: ['step-li-conn'],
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
          id: 'step-li-conn',
          type: 'SEND_LINKEDIN_CONNECTION',
          name: 'Connect on LinkedIn',
          position: { x: -120, y: 480 },
          delayBefore: { mode: 'IMMEDIATE' },
          nextStepIds: ['step-li-dm'],
          settings: {
            messageChannelId: '550e8400-e29b-41d4-a716-446655440000',
            noteTemplate: 'Saw you read my note!',
            ifAlreadyConnected: 'SKIP_TO_NEXT',
          },
        },
        {
          id: 'step-li-dm',
          type: 'SEND_LINKEDIN_DM',
          name: 'Follow-up DM',
          position: { x: -120, y: 640 },
          delayBefore: {
            mode: 'DURATION',
            days: 2,
            hours: 0,
            minutes: 0,
            countBusinessDaysOnly: false,
          },
          nextStepIds: [],
          settings: {
            messageChannelId: '550e8400-e29b-41d4-a716-446655440000',
            bodyTemplate: 'Thanks for connecting!',
            ifNotConnected: 'SKIP_STEP',
          },
        },
      ],
    };

    const workflowContent = convertCampaignSequenceToWorkflowVersionContent({
      sequence: original,
    });
    const roundTripped =
      convertWorkflowVersionToCampaignSequence(workflowContent);

    expect(roundTripped).toEqual(original);
  });

  it('folds standalone DELAY nodes and skips EMPTY placeholders', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: {
        type: 'MANUAL',
        nextStepIds: ['email-1'],
      },
      steps: [
        {
          id: 'email-1',
          name: 'Email 1',
          type: 'SEND_EMAIL',
          nextStepIds: ['delay-1'],
          settings: {
            input: {
              connectedAccountId: 'acc-1',
              fromHandle: 'alice@acme.com',
              subject: 'Hello',
              body: 'Body',
            },
          },
        },
        {
          id: 'delay-1',
          name: 'Wait 3 days',
          type: 'DELAY',
          nextStepIds: ['empty-1'],
          settings: {
            input: {
              delayType: 'DURATION',
              duration: { days: 3, hours: 0, minutes: 0 },
            },
          },
        },
        {
          id: 'empty-1',
          name: 'Empty',
          type: 'EMPTY',
          nextStepIds: ['dm-1'],
          settings: { input: {} },
        },
        {
          id: 'dm-1',
          name: 'DM 1',
          type: 'SEND_LINKEDIN_DM',
          nextStepIds: [],
          settings: {
            input: {
              messageChannelId: 'chan-1',
              message: 'Following up',
            },
          },
        },
      ],
    });

    expect(sequence.entryStepId).toBe('email-1');
    expect(sequence.steps).toHaveLength(2);
    expect(sequence.steps[0]?.nextStepIds).toEqual(['dm-1']);
    expect(sequence.steps[1]?.delayBefore).toEqual({
      mode: 'DURATION',
      days: 3,
      hours: 0,
      minutes: 0,
      countBusinessDaysOnly: false,
    });
  });

  it('keeps a delay whose parent was created after its target', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: ['email-1'] },
      steps: [
        {
          id: 'dm-1',
          name: 'DM 1',
          type: 'SEND_LINKEDIN_DM',
          nextStepIds: [],
        },
        {
          id: 'email-1',
          name: 'Email 1',
          type: 'SEND_EMAIL',
          nextStepIds: ['delay-1'],
        },
        {
          id: 'delay-1',
          name: 'Wait',
          type: 'DELAY',
          nextStepIds: ['dm-1'],
          settings: {
            input: {
              delayType: 'DURATION',
              duration: { days: '1', seconds: 90 },
            },
          },
        },
      ],
    });

    expect(sequence.steps[0]?.delayBefore).toEqual({
      mode: 'DURATION',
      days: 1,
      hours: 0,
      minutes: 2,
      countBusinessDaysOnly: false,
    });
  });

  it('has no entry step when the trigger is not connected', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: [] },
      steps: [{ id: 'email-1', name: 'Email 1', type: 'SEND_EMAIL' }],
    });

    expect(sequence.entryStepId).toBeNull();
  });

  it('versions the unversioned email documents saved by the workflow editor', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: ['email-1'] },
      steps: [
        {
          id: 'email-1',
          name: 'Email 1',
          type: 'SEND_EMAIL',
          settings: { input: { body: '{"type":"doc","content":[]}' } },
        },
      ],
    });

    expect(sequence.steps[0]).toHaveProperty(
      'settings.bodyTemplate',
      '{"type":"doc","content":[],"attrs":{"schemaVersion":1}}',
    );
  });

  it('carries oversized durations into larger units', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: ['delay-1'] },
      steps: [
        {
          id: 'delay-1',
          name: 'Wait',
          type: 'DELAY',
          nextStepIds: ['email-1'],
          settings: {
            input: { delayType: 'DURATION', duration: { minutes: 1530 } },
          },
        },
        { id: 'email-1', name: 'Email 1', type: 'SEND_EMAIL' },
      ],
    });

    expect(sequence.steps[0]?.delayBefore).toEqual({
      mode: 'DURATION',
      days: 1,
      hours: 1,
      minutes: 30,
      countBusinessDaysOnly: false,
    });
  });

  it('reuses the parent subject for a threaded reply without one', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: ['email-1'] },
      steps: [
        {
          id: 'email-1',
          name: 'Email 1',
          type: 'SEND_EMAIL',
          nextStepIds: ['email-2'],
          settings: { input: { subject: 'Intro' } },
        },
        {
          id: 'email-2',
          name: 'Email 2',
          type: 'SEND_EMAIL',
          settings: {
            input: { subject: '', replyToPreviousStepId: 'email-1' },
          },
        },
      ],
    });

    expect(sequence.steps[1]).toHaveProperty('settings.subject', 'Re: Intro');
  });

  it('detects unsupported workflow actions', () => {
    const unsupported = findUnsupportedCampaignWorkflowSteps([
      { id: '1', name: 'Email', type: 'SEND_EMAIL' },
      { id: '2', name: 'Unknown', type: 'UNKNOWN_ACTION' },
    ]);

    expect(unsupported).toEqual([
      { id: '2', name: 'Unknown', type: 'UNKNOWN_ACTION' },
    ]);
  });

  it('keeps an iterator and its loop body together as one action step', () => {
    const steps = [
      {
        id: 'iterator',
        name: 'Iterator',
        type: 'ITERATOR',
        nextStepIds: ['request'],
        settings: { input: { initialLoopStepIds: ['update'] } },
      },
      {
        id: 'update',
        name: 'Update Record',
        type: 'UPDATE_RECORD',
        nextStepIds: ['iterator'],
        settings: { input: {} },
      },
      {
        id: 'request',
        name: 'HTTP Request',
        type: 'HTTP_REQUEST',
        nextStepIds: [],
        settings: { input: {} },
      },
    ];

    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: ['iterator'] },
      steps,
    });

    expect(sequence.steps.map((step) => step.id)).toEqual([
      'iterator',
      'request',
    ]);
    expect(
      validateCampaignSequence({ sequence, requireExecutableSteps: true }),
    ).toEqual([]);

    const content = convertCampaignSequenceToWorkflowVersionContent({
      sequence,
    });

    expect(content.steps.map((step) => step.id)).toEqual([
      'iterator',
      'update',
      'request',
    ]);
  });

  it('rejects outreach steps inside an iterator', () => {
    const sequence = convertWorkflowVersionToCampaignSequence({
      trigger: { type: 'MANUAL', nextStepIds: ['iterator'] },
      steps: [
        {
          id: 'iterator',
          name: 'Iterator',
          type: 'ITERATOR',
          nextStepIds: [],
          settings: { input: { initialLoopStepIds: ['email'] } },
        },
        {
          id: 'email',
          name: 'Send Email',
          type: 'SEND_EMAIL',
          nextStepIds: ['iterator'],
          settings: { input: {} },
        },
      ],
    });

    expect(
      validateCampaignSequence({ sequence, requireExecutableSteps: true }).map(
        (issue) => issue.code,
      ),
    ).toEqual(['UNSUPPORTED_LOOP_STEP']);
  });
});
