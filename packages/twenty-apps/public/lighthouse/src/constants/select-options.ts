export const AUDIT_STATUS_OPTIONS = [
  {
    id: '7c044877-3f4a-4093-8153-77dba7295801',
    value: 'QUEUED',
    label: 'Queued',
    color: 'gray',
    position: 0,
  },
  {
    id: '0be793df-fe72-42dd-963b-cf334f5082e7',
    value: 'RUNNING',
    label: 'Running',
    color: 'blue',
    position: 1,
  },
  {
    id: '4d1a6bae-213b-44d5-9d75-8b1c6ac90c66',
    value: 'COMPLETED',
    label: 'Completed',
    color: 'green',
    position: 2,
  },
  {
    id: '5aba27b2-8fcc-4694-ab05-09b9169051f7',
    value: 'FAILED',
    label: 'Failed',
    color: 'red',
    position: 3,
  },
] as const;

export const STRATEGY_OPTIONS = [
  {
    id: '10905d7f-c524-403c-b9db-a964231df2fe',
    value: 'MOBILE',
    label: 'Mobile',
    color: 'blue',
    position: 0,
  },
  {
    id: '1fbc65b5-d82f-4ad1-96ea-373faa3cf41c',
    value: 'DESKTOP',
    label: 'Desktop',
    color: 'purple',
    position: 1,
  },
] as const;

export const FIELD_DATA_CATEGORY_OPTIONS = [
  {
    id: '5c33db77-dcb2-4f6f-a6e0-67095e015e15',
    value: 'FAST',
    label: 'Fast',
    color: 'green',
    position: 0,
  },
  {
    id: '7898fab0-07f2-4f94-95f8-e5016d5d636e',
    value: 'AVERAGE',
    label: 'Needs improvement',
    color: 'orange',
    position: 1,
  },
  {
    id: 'ad297af8-7fae-4c99-9df1-2a81bec5b881',
    value: 'SLOW',
    label: 'Slow',
    color: 'red',
    position: 2,
  },
  {
    id: '48b2e888-dabe-476b-9127-ccdd108b1001',
    value: 'NO_DATA',
    label: 'No field data',
    color: 'gray',
    position: 3,
  },
] as const;

export type AuditStatus = (typeof AUDIT_STATUS_OPTIONS)[number]['value'];
export type AuditStrategy = (typeof STRATEGY_OPTIONS)[number]['value'];
export type FieldDataCategory =
  (typeof FIELD_DATA_CATEGORY_OPTIONS)[number]['value'];
