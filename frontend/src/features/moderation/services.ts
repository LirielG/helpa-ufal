import { api } from "@/services/api";
import type {
  CreateModerationDecisionRequest,
  ListReportedActivitiesResponse,
  ModerationDecision,
  ReportedActivityStatus,
} from "@/services/contracts/moderation";

export const REPORTED_ACTIVITIES_PAGE_LIMIT = 20;

export interface FetchReportedActivitiesParams {
  status: ReportedActivityStatus;
  page?: number;
  limit?: number;
}

/**
 * Fetches the paginated moderation queue (`GET /reported-activities`).
 *
 * Throws ApiError on failure — callers map the status to a pt-BR message.
 */
export async function fetchReportedActivities({
  status,
  page = 1,
  limit = REPORTED_ACTIVITIES_PAGE_LIMIT,
}: FetchReportedActivitiesParams): Promise<ListReportedActivitiesResponse> {
  return api.get<ListReportedActivitiesResponse>("/reported-activities", {
    params: { status, page, limit },
  });
}

/**
 * Closes every open report of an activity with one verdict
 * (`POST /activities/:activityId/moderation-decisions`).
 *
 * Throws ApiError on failure.
 */
export async function createModerationDecision(
  activityId: string,
  body: CreateModerationDecisionRequest,
): Promise<ModerationDecision> {
  return api.post<ModerationDecision>(
    `/activities/${activityId}/moderation-decisions`,
    body,
  );
}
