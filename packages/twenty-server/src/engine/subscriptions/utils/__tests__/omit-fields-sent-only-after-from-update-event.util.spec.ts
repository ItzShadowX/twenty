import { type ObjectRecordSubscriptionEvent } from 'src/engine/subscriptions/types/object-record-subscription-event.type';
import { omitFieldsSentOnlyAfterFromUpdateEvent } from 'src/engine/subscriptions/utils/omit-fields-sent-only-after-from-update-event.util';
import { DatabaseEventAction } from 'src/engine/workspace-event-emitter/enums/database-event-action';

const buildEvent = (
  overrides: Partial<ObjectRecordSubscriptionEvent>,
): ObjectRecordSubscriptionEvent =>
  ({
    action: DatabaseEventAction.UPDATED,
    objectNameSingular: 'workflowRun',
    recordId: 'run-1',
    properties: {
      updatedFields: ['state', 'status'],
      before: { id: 'run-1', status: 'RUNNING', state: { step: 1 } },
      after: { id: 'run-1', status: 'COMPLETED', state: { step: 2 } },
      diff: {
        state: { before: { step: 1 }, after: { step: 2 } },
        status: { before: 'RUNNING', after: 'COMPLETED' },
      },
    },
    ...overrides,
  }) as ObjectRecordSubscriptionEvent;

describe('omitFieldsSentOnlyAfterFromUpdateEvent', () => {
  it('sends a workflow run state only in after', () => {
    expect(omitFieldsSentOnlyAfterFromUpdateEvent(buildEvent({}))).toEqual(
      buildEvent({
        properties: {
          updatedFields: ['state', 'status'],
          before: { id: 'run-1', status: 'RUNNING' },
          after: { id: 'run-1', status: 'COMPLETED', state: { step: 2 } },
          diff: { status: { before: 'RUNNING', after: 'COMPLETED' } },
        },
      } as Partial<ObjectRecordSubscriptionEvent>),
    );
  });

  it('leaves the original event untouched', () => {
    const event = buildEvent({});

    omitFieldsSentOnlyAfterFromUpdateEvent(event);

    expect(event).toEqual(buildEvent({}));
  });

  it('keeps other objects and actions as they are', () => {
    const personEvent = buildEvent({ objectNameSingular: 'person' });
    const deletedRunEvent = buildEvent({ action: DatabaseEventAction.DELETED });

    expect(omitFieldsSentOnlyAfterFromUpdateEvent(personEvent)).toBe(
      personEvent,
    );
    expect(omitFieldsSentOnlyAfterFromUpdateEvent(deletedRunEvent)).toBe(
      deletedRunEvent,
    );
  });
});
