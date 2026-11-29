/**
 * Wire types for `GET /reported-activities` and
 * `POST /activities/:activityId/moderation-decisions`.
 *
 * Written from the Bruno examples (`backend/docs/bruno/Reports/*`), not from
 * the backend code (§8).
 */

import type { ActivityStatus } from "./activity";
import type { Paginated } from "./common";

export type ReportReason =
  "SPAM" | "INAPPROPRIATE_CONTENT" | "MISINFORMATION" | "DUPLICATE" | "OTHER";

/** `UPHELD` removes the activity; `REJECTED` keeps it published. */
export type ModerationVerdict = "UPHELD" | "REJECTED";

export type ReportedActivityStatus = "open" | "decided";

export interface ModerationUser {
  id: string;
  fullName: string;
}

export interface ModerationReport {
  id: string;
  category: ReportReason;
  /** Always null for the activity's author, who sees only the category. */
  description: string | null;
  /** Always null for the activity's author. */
  createdAt: string | null;
  /**
   * null when the reporter's account was removed, and always null for the
   * activity's author.
   */
  reporter: ModerationUser | null;
}

export interface ModerationDecision {
  id: string;
  verdict: ModerationVerdict;
  justification: string;
  createdAt: string;
  /** null when the manager's account was removed. */
  decidedBy: ModerationUser | null;
  /** The reports this decision closed. */
  reports: ModerationReport[];
}

export interface ReportedActivitySummary {
  id: string;
  title: string;
  status: ActivityStatus;
  authorId: string;
  removedByModerationAt: string | null;
}

export interface ReportedActivity {
  activity: ReportedActivitySummary;
  openReports: ModerationReport[];
  /** Most recent first. */
  decisions: ModerationDecision[];
}

export type ListReportedActivitiesResponse = Paginated<ReportedActivity>;

export interface CreateModerationDecisionRequest {
  verdict: ModerationVerdict;
  justification: string;
  /** Must match the activity's open reports exactly, or the API answers 409 `REPORTS_CHANGED`. */
  reportIds: string[];
}
