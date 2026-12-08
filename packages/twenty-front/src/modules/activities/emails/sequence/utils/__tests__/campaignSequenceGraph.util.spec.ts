import {
  MessageCampaignStatus,
  type CampaignSequenceDefinition,
} from 'twenty-shared/types';
import {
  buildDefaultCampaignSendingSchedule,
  buildDefaultCampaignStep,
} from 'twenty-shared/utils';

import {
  buildCampaignSequenceDiagram,
  deleteStepFromSequence,
  insertStepIntoSequence,
  resolveCampaignSequence,
} from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';
import { type MessageCampaign } from '@/activities/emails/types/MessageCampaign';

describe('campaignSequenceGraph.util', () => {
  const baseCampaign: MessageCampaign = {
    __typename: 'MessageCampaign',
    id: 'camp-1',
    name: 'Outbound Sequence',
    subject: 'Hi {{firstName}}',
    bodyTemplate: '{"type":"doc","content":[]}',
    fromAddress: { primaryEmail: 'sales@acme.com' },
    unsubscribeTopicId: null,
    listId: 'list-1',
    status: MessageCampaignStatus.DRAFT,
    mode: 'SEQUENCE',
    sequenceDefinition: null,
    sendingSchedule: null,
    scheduledAt: null,
    sentAt: null,
    sentCount: 0,
    deliveredCount: 0,
    failedCount: 0,
    skippedCount: 0,
    bouncedCount: 0,
    complainedCount: 0,
    uniqueClickCount: 0,
    clickRate: 0,
    uniqueOpenCount: 0,
    openRate: 0,
  };

  it('auto-converts a legacy draft campaign into a 1-step sequence', () => {
    const sequence = resolveCampaignSequence(baseCampaign);

    expect(sequence.steps).toHaveLength(1);
    expect(sequence.steps[0].type).toBe('SEND_EMAIL');
    expect(sequence.entryStepId).toBe(sequence.steps[0].id);
  });

  it('inserts branched steps and generates diagram nodes with delay and branch labels', () => {
    let sequence: CampaignSequenceDefinition =
      resolveCampaignSequence(baseCampaign);
    const emailStepId = sequence.entryStepId!;

    const conditionStep = buildDefaultCampaignStep({
      type: 'CONDITION',
      id: 'step-cond',
      upstreamStepId: emailStepId,
    });

    sequence = insertStepIntoSequence({
      sequence,
      newStep: conditionStep,
      parentStepId: emailStepId,
    });

    const openedBranchId =
      conditionStep.type === 'CONDITION'
        ? conditionStep.settings.branches[0].id
        : '';

    const linkedInConnStep = buildDefaultCampaignStep({
      type: 'SEND_LINKEDIN_CONNECTION',
      id: 'step-li-conn',
      isEntryStep: true,
    });

    sequence = insertStepIntoSequence({
      sequence,
      newStep: linkedInConnStep,
      parentStepId: 'step-cond',
      branchId: openedBranchId,
    });

    const { nodes, edges } = buildCampaignSequenceDiagram({
      sequence,
      schedule: buildDefaultCampaignSendingSchedule('America/New_York'),
      metricsByStepId: new Map(),
      listName: 'Founders',
      isEditable: true,
      onAddStep: jest.fn(),
      onSelectStep: jest.fn(),
      onOpenSchedule: jest.fn(),
    });

    // Trigger + Email + Condition + LinkedIn Connection
    expect(nodes).toHaveLength(4);
    expect(edges).toHaveLength(3);

    const emailToConditionEdge = edges.find((edge) => edge.target === 'step-cond');

    expect(emailToConditionEdge?.data?.delayLabel).toBe('Wait 2d');

    const condToLiEdge = edges.find((edge) => edge.target === 'step-li-conn');

    expect(condToLiEdge?.data?.branchLabel).toBe('Opened email');
  });

  it('re-links parent to child when deleting a middle step', () => {
    let sequence = resolveCampaignSequence(baseCampaign);
    const step1 = sequence.entryStepId!;
    const step2 = buildDefaultCampaignStep({ type: 'SEND_LINKEDIN_CONNECTION', id: 'step-2' });
    const step3 = buildDefaultCampaignStep({ type: 'SEND_LINKEDIN_DM', id: 'step-3' });

    sequence = insertStepIntoSequence({ sequence, newStep: step2, parentStepId: step1 });
    sequence = insertStepIntoSequence({ sequence, newStep: step3, parentStepId: 'step-2' });

    const afterDelete = deleteStepFromSequence({ sequence, stepId: 'step-2' });

    expect(afterDelete.steps).toHaveLength(2);
    expect(afterDelete.steps[0].nextStepIds).toEqual(['step-3']);
  });
});
