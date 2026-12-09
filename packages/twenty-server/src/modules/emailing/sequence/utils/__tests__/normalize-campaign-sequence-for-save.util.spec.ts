import { type CampaignSequenceDefinition } from 'twenty-shared/types';
import {
  EMAIL_DOCUMENT_SCHEMA_VERSION,
  parseEmailDocument,
} from 'twenty-shared/utils';

import {
  normalizeCampaignEmailBodyTemplate,
  normalizeCampaignSequenceForSave,
} from 'src/modules/emailing/sequence/utils/normalize-campaign-sequence-for-save.util';

describe('normalizeCampaignSequenceForSave', () => {
  it('converts plain text email bodies into stamped TipTap documents', () => {
    const { serialized, document } = normalizeCampaignEmailBodyTemplate(
      'Hi {{name.firstName | default: "there"}},\n\nQuick question about your site.',
    );

    expect(document).not.toBeNull();
    expect(document?.attrs?.schemaVersion).toBe(EMAIL_DOCUMENT_SCHEMA_VERSION);
    expect(document?.attrs?.canvasTheme).toBeDefined();
    expect(document?.content).toHaveLength(2);

    const reparsed = parseEmailDocument(JSON.parse(serialized));

    expect(reparsed.success).toBe(true);
  });

  it('stamps existing serialized TipTap JSON bodies without double-wrapping', () => {
    const rawDoc = JSON.stringify({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Hello {{name.firstName}}' }],
        },
      ],
    });

    const { document } = normalizeCampaignEmailBodyTemplate(rawDoc);

    expect(document?.attrs?.schemaVersion).toBe(EMAIL_DOCUMENT_SCHEMA_VERSION);
    expect(document?.content).toHaveLength(1);
  });

  it('collects variables across email, LinkedIn connection, and LinkedIn DM steps and auto-positions steps', () => {
    const sequence: CampaignSequenceDefinition = {
      schemaVersion: 1,
      entryStepId: 'step-email',
      steps: [
        {
          id: 'step-email',
          type: 'SEND_EMAIL',
          name: 'Initial Email',
          position: null,
          delayBefore: { mode: 'IMMEDIATE' },
          nextStepIds: ['step-cond'],
          settings: {
            senderType: 'ROTATION_GROUP',
            rotationGroupId: '11111111-1111-4111-8111-111111111111',
            subject: 'Quick note for {{name.firstName}}',
            bodyTemplate:
              'Hi {{name.firstName}}, best regards {{sender.firstName}}',
            trackOpens: true,
            trackClicks: true,
          },
        },
        {
          id: 'step-cond',
          type: 'CONDITION',
          name: 'Has LinkedIn?',
          position: null,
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
                id: 'branch-yes',
                label: 'Has profile',
                predicate: { kind: 'HAS_LINKEDIN_PROFILE' },
                nextStepIds: ['step-li-conn'],
              },
              {
                id: 'branch-else',
                label: 'Else',
                predicate: { kind: 'ELSE' },
                nextStepIds: ['step-li-dm'],
              },
            ],
          },
        },
        {
          id: 'step-li-conn',
          type: 'SEND_LINKEDIN_CONNECTION',
          name: 'Connect',
          position: null,
          delayBefore: { mode: 'IMMEDIATE' },
          nextStepIds: [],
          settings: {
            rotationGroupId: '22222222-2222-4222-8222-222222222222',
            noteTemplate: 'Hi {{fullName}}, let us connect',
            ifAlreadyConnected: 'SKIP_TO_NEXT',
          },
        },
        {
          id: 'step-li-dm',
          type: 'SEND_LINKEDIN_DM',
          name: 'Follow up DM',
          position: null,
          delayBefore: { mode: 'IMMEDIATE' },
          nextStepIds: [],
          settings: {
            rotationGroupId: '22222222-2222-4222-8222-222222222222',
            bodyTemplate: 'Following up, {{jobTitle | default: "friend"}}',
            ifNotConnected: 'SKIP_STEP',
          },
        },
      ],
    };

    const result = normalizeCampaignSequenceForSave(sequence);

    expect(result.variablesUsed).toEqual([
      'fullName',
      'jobTitle',
      'name.firstName',
      'sender.firstName',
    ]);

    const positions = new Map(
      result.sequence.steps.map((step) => [step.id, step.position]),
    );

    expect(positions.get('step-email')).toEqual({ x: 0, y: 160 });
    expect(positions.get('step-cond')).toEqual({ x: 0, y: 320 });
    expect(positions.get('step-li-conn')?.x).not.toBe(
      positions.get('step-li-dm')?.x,
    );
    expect(positions.get('step-li-conn')?.y).toBe(480);
    expect(positions.get('step-li-dm')?.y).toBe(480);
  });
});
