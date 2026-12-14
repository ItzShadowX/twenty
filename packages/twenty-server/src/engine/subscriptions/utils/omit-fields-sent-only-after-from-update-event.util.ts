import { isDefined } from 'twenty-shared/utils';

import { UPDATE_EVENT_FIELDS_SENT_ONLY_AFTER_BY_OBJECT_NAME } from 'src/engine/subscriptions/constants/update-event-fields-sent-only-after-by-object-name.constant';
import { type ObjectRecordSubscriptionEvent } from 'src/engine/subscriptions/types/object-record-subscription-event.type';
import { DatabaseEventAction } from 'src/engine/workspace-event-emitter/enums/database-event-action';

const omitFields = (
  record: unknown,
  fieldNames: readonly string[],
): unknown => {
  if (!isDefined(record) || typeof record !== 'object') {
    return record;
  }

  return Object.fromEntries(
    Object.entries(record).filter(
      ([fieldName]) => !fieldNames.includes(fieldName),
    ),
  );
};

export const omitFieldsSentOnlyAfterFromUpdateEvent = (
  event: ObjectRecordSubscriptionEvent,
): ObjectRecordSubscriptionEvent => {
  const fieldNames =
    UPDATE_EVENT_FIELDS_SENT_ONLY_AFTER_BY_OBJECT_NAME[
      event.objectNameSingular
    ];

  if (event.action !== DatabaseEventAction.UPDATED || !isDefined(fieldNames)) {
    return event;
  }

  const properties = event.properties as Record<string, unknown>;

  return {
    ...event,
    properties: {
      ...properties,
      before: omitFields(properties.before, fieldNames),
      diff: omitFields(properties.diff, fieldNames),
    },
  } as ObjectRecordSubscriptionEvent;
};
