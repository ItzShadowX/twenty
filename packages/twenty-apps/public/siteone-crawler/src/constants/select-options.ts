export const COMPANY_STATUS_OPTIONS = [
  {
    id: '94cab3ec-0259-4407-baef-e2e830935a5a',
    value: 'QUEUED',
    label: 'Queued',
    color: 'gray',
    position: 0,
  },
  {
    id: '86ee8ff7-64d0-4429-9609-e6b7361a1754',
    value: 'RUNNING',
    label: 'Running',
    color: 'blue',
    position: 1,
  },
  {
    id: '7626d581-5b1d-4876-8bdb-515f3d9925f0',
    value: 'COMPLETED',
    label: 'Completed',
    color: 'green',
    position: 2,
  },
  {
    id: '5155bd4b-a894-483b-adc5-ef6be2935275',
    value: 'FAILED',
    label: 'Failed',
    color: 'red',
    position: 3,
  },
] as const;

export const AUDIT_STATUS_OPTIONS = [
  {
    id: '353a3379-f33e-4d9d-911e-c98dae2335b4',
    value: 'RUNNING',
    label: 'Running',
    color: 'blue',
    position: 0,
  },
  {
    id: 'a1997ed7-a2e4-4e8b-a137-dfe9a77f950e',
    value: 'COMPLETED',
    label: 'Completed',
    color: 'green',
    position: 1,
  },
  {
    id: '88bbe3d9-c969-42bf-8bc2-958a1d5713ac',
    value: 'FAILED',
    label: 'Failed',
    color: 'red',
    position: 2,
  },
] as const;

export type CompanyAuditStatus =
  (typeof COMPANY_STATUS_OPTIONS)[number]['value'];
export type AuditRecordStatus = (typeof AUDIT_STATUS_OPTIONS)[number]['value'];
