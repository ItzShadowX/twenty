export type TeamsCallSummarySelectionObject =
  'callRecordings' | 'calendarEvents';

export type TeamsCallSummarySelection = {
  objectName: TeamsCallSummarySelectionObject;
  filter: Record<string, unknown>;
};
