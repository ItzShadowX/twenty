import { buildRecordedDeliveryResult } from 'src/modules/emailing/sequence/utils/build-recorded-delivery-result.util';
import { type CampaignDeliveryWorkspaceEntity } from 'src/modules/emailing/standard-objects/campaign-delivery.workspace-entity';

const NOW = new Date('2026-06-01T12:00:00Z');

const resolve = (delivery: Partial<CampaignDeliveryWorkspaceEntity>) =>
  buildRecordedDeliveryResult({
    delivery: {
      id: 'delivery-id',
      ...delivery,
    } as CampaignDeliveryWorkspaceEntity,
    now: NOW,
  });

describe('buildRecordedDeliveryResult', () => {
  it('should let a step with nothing recorded send', () => {
    expect(
      buildRecordedDeliveryResult({ delivery: null, now: NOW }),
    ).toBeNull();
    expect(resolve({ state: 'QUEUED' })).toBeNull();
  });

  it('should report a sent delivery with its threading references', () => {
    expect(
      resolve({
        state: 'SENT',
        messageId: 'message-id',
        headerMessageId: '<header@example.com>',
        messageThreadId: 'thread-id',
      }),
    ).toEqual({
      outcome: 'SENT',
      deliveryId: 'delivery-id',
      messageId: 'message-id',
      headerMessageId: '<header@example.com>',
      messageThreadId: 'thread-id',
    });
  });

  it('should never report a failed delivery as sent', () => {
    expect(
      resolve({ state: 'FAILED', failureReason: 'CONFIGURATION_ERROR' }),
    ).toMatchObject({ outcome: 'FAILED' });
  });

  it.each([
    ['SUPPRESSED', false],
    ['MISSING_EMAIL_ADDRESS', true],
  ] as const)(
    'should keep a %s skip, continuing the sequence: %s',
    (skipReason, continueSequence) => {
      expect(resolve({ state: 'SKIPPED', skipReason })).toMatchObject({
        outcome: 'SKIPPED',
        reason: skipReason,
        continueSequence,
      });
    },
  );

  it('should wait out a live claim', () => {
    const claimExpiresAt = new Date('2026-06-01T12:05:00Z');

    expect(resolve({ state: 'SENDING', claimExpiresAt })).toMatchObject({
      outcome: 'DEFER',
      retryAt: claimExpiresAt,
    });
  });

  it('should fail an expired claim rather than send twice', () => {
    expect(
      resolve({
        state: 'SENDING',
        claimExpiresAt: new Date('2026-06-01T11:00:00Z'),
      }),
    ).toMatchObject({ outcome: 'FAILED' });
  });
});
