// A running workflow rewrites its whole state on every step, which can reach megabytes
export const UPDATE_EVENT_FIELDS_SENT_ONLY_AFTER_BY_OBJECT_NAME: Partial<
  Record<string, readonly string[]>
> = {
  workflowRun: ['state'],
};
