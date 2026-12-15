import { RestApiClient } from 'twenty-client-sdk/rest';
import { enqueueSnackbar, t } from 'twenty-sdk/front-component';

import { TEAMS_GENERATE_CALL_SUMMARIES_ROUTE_PATH } from 'src/features/transcripts/constants/teams-generate-call-summaries-route-path';
import { getTeamsCallSummariesSnackbar } from 'src/features/transcripts/front-components/utils/get-teams-call-summaries-snackbar';
import { type TeamsGenerateCallSummariesResult } from 'src/features/transcripts/logic-functions/types/teams-generate-call-summaries-result.type';

export type TeamsCallSummariesRequest =
  | { callRecordingIds: string[] }
  | { calendarEventIds: string[] }
  | { callRecordingFilter: Record<string, unknown> }
  | { calendarEventFilter: Record<string, unknown> };

const postTeamsCallSummaries = (
  body: TeamsCallSummariesRequest & { countOnly?: boolean },
) =>
  new RestApiClient().post<TeamsGenerateCallSummariesResult>(
    `/s${TEAMS_GENERATE_CALL_SUMMARIES_ROUTE_PATH}`,
    body,
  );

export const countTeamsCallSummariesSelection = async (
  request: TeamsCallSummariesRequest,
): Promise<number | null> => {
  try {
    const result = await postTeamsCallSummaries({
      ...request,
      countOnly: true,
    });

    return result.outcome === 'counted' ? result.count : null;
  } catch {
    return null;
  }
};

export const requestTeamsCallSummaries = async (
  request: TeamsCallSummariesRequest,
): Promise<void> => {
  try {
    await enqueueSnackbar(
      getTeamsCallSummariesSnackbar(await postTeamsCallSummaries(request)),
    );
  } catch {
    await enqueueSnackbar({
      message: t('Summary generation failed.'),
      variant: 'error',
    });
  }
};
