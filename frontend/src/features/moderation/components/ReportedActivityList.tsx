import { useRef, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { ACTION_STATUS_LABELS } from "@/features/dashboard/constants";
import { REPORT_REASONS } from "@/features/report/constants/reportReasons";
import type {
  ModerationDecision,
  ModerationReport,
  ModerationVerdict,
  ReportReason,
  ReportedActivity,
} from "@/services/contracts/moderation";
import { formatDate } from "@/utils/date";
import {
  AUTHOR_CANNOT_DECIDE_MESSAGE,
  COMPLETED_CANNOT_BE_REMOVED_MESSAGE,
} from "../errors";

const CATEGORY_LABELS: Record<ReportReason, string> = Object.fromEntries(
  REPORT_REASONS.map(({ value, label }) => [value, label]),
) as Record<ReportReason, string>;

const VERDICT_LABELS: Record<ModerationVerdict, string> = {
  UPHELD: "Ação removida",
  REJECTED: "Ação mantida",
};

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function ReportEntry({ report }: { report: ModerationReport }) {
  const hasDescription =
    report.description !== null && report.description.trim().length > 0;

  return (
    <li className="rounded-lg bg-gray-50 px-4 py-3 text-sm space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold text-red-700">
          {CATEGORY_LABELS[report.category] ?? report.category}
        </span>
        <span className="text-xs text-gray-500">
          {formatDate(report.createdAt)}
        </span>
      </div>
      <p className="text-gray-700 break-words leading-relaxed">
        {hasDescription ? (
          report.description
        ) : (
          <span className="italic text-gray-500">Sem descrição</span>
        )}
      </p>
      <p className="text-xs text-gray-600">
        Denunciado por: {report.reporter?.fullName ?? "Conta removida"}
      </p>
    </li>
  );
}

function DecisionEntry({ decision }: { decision: ModerationDecision }) {
  return (
    <li className="rounded-lg border border-gray-200 px-4 py-3 text-sm space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span
          className={`font-semibold ${
            decision.verdict === "UPHELD" ? "text-red-700" : "text-green-700"
          }`}
        >
          {VERDICT_LABELS[decision.verdict]}
        </span>
        <span className="text-xs text-gray-500">
          {decision.decidedBy?.fullName ?? "Conta removida"} ·{" "}
          {formatDate(decision.createdAt)}
        </span>
      </div>
      <p className="text-gray-700 break-words leading-relaxed">
        {decision.justification}
      </p>
      <ul
        aria-label="Denúncias encerradas por esta decisão"
        className="space-y-2"
      >
        {decision.reports.map((report) => (
          <ReportEntry key={report.id} report={report} />
        ))}
      </ul>
    </li>
  );
}

interface ReportedActivityListProps {
  items: ReportedActivity[];
  currentUserId: string | undefined;
  /** Present on the "open" tab; absent on "decided", where items are read-only. */
  onDecide?: (item: ReportedActivity, verdict: ModerationVerdict) => void;
}

export function ReportedActivityList({
  items,
  currentUserId,
  onDecide,
}: ReportedActivityListProps) {
  const itemRefs = useRef<Array<HTMLElement | null>>([]);

  const handleItemKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    index: number,
  ) => {
    // Only the card itself navigates; arrows inside the details summary or a
    // button keep their native behavior.
    if (event.target !== event.currentTarget) return;

    const target =
      event.key === "ArrowDown"
        ? index + 1
        : event.key === "ArrowUp"
          ? index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? items.length - 1
              : null;

    if (target === null || target < 0 || target >= items.length) return;

    event.preventDefault();
    itemRefs.current[target]?.focus();
  };

  return (
    <ul aria-label="Ações denunciadas" className="space-y-4">
      {items.map((item, index) => {
        const { activity, openReports, decisions } = item;
        const headingId = `reported-activity-${activity.id}`;
        const noticeId = `reported-activity-notice-${activity.id}`;
        const isAuthor = activity.authorId === currentUserId;
        const isCompleted = activity.status === "COMPLETED";
        const notice = isAuthor
          ? AUTHOR_CANNOT_DECIDE_MESSAGE
          : isCompleted
            ? COMPLETED_CANNOT_BE_REMOVED_MESSAGE
            : null;

        return (
          <li key={activity.id}>
            <article
              ref={(node) => {
                itemRefs.current[index] = node;
              }}
              data-report-card
              tabIndex={0}
              aria-labelledby={headingId}
              onKeyDown={(event) => handleItemKeyDown(event, index)}
              className="rounded-xl border border-gray-300 bg-white p-5 shadow-xs space-y-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B75BB]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 id={headingId} className="text-base font-semibold">
                    <Link
                      to={`/activity/${activity.id}`}
                      className="text-[#1B75BB] hover:underline rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B75BB]"
                    >
                      {activity.title}
                    </Link>
                  </h2>
                  <p className="text-xs text-gray-600">
                    {ACTION_STATUS_LABELS[activity.status] ?? activity.status}
                  </p>
                </div>

                {activity.removedByModerationAt && (
                  <span className="shrink-0 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
                    Removida pela moderação
                  </span>
                )}
              </div>

              {openReports.length > 0 && (
                <section aria-label="Denúncias abertas" className="space-y-2">
                  <h3 className="text-sm font-semibold text-gray-900">
                    {countLabel(
                      openReports.length,
                      "denúncia aberta",
                      "denúncias abertas",
                    )}
                  </h3>
                  <ul className="space-y-2">
                    {openReports.map((report) => (
                      <ReportEntry key={report.id} report={report} />
                    ))}
                  </ul>
                </section>
              )}

              {decisions.length > 0 && (
                <details className="group">
                  <summary className="cursor-pointer text-sm font-semibold text-gray-800 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B75BB]">
                    Decisões anteriores ({decisions.length})
                  </summary>
                  <ul className="mt-3 space-y-3">
                    {decisions.map((decision) => (
                      <DecisionEntry key={decision.id} decision={decision} />
                    ))}
                  </ul>
                </details>
              )}

              {onDecide && openReports.length > 0 && (
                <div className="flex flex-col gap-2 pt-3 border-t border-gray-100 sm:flex-row sm:items-center sm:justify-end">
                  {notice && (
                    <p
                      id={noticeId}
                      className="text-xs text-gray-600 sm:mr-auto"
                    >
                      {notice}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={isAuthor}
                      aria-describedby={isAuthor ? noticeId : headingId}
                      onClick={() => onDecide(item, "REJECTED")}
                    >
                      Manter ação
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={isAuthor || isCompleted}
                      aria-describedby={notice ? noticeId : headingId}
                      onClick={() => onDecide(item, "UPHELD")}
                    >
                      Remover ação
                    </Button>
                  </div>
                </div>
              )}
            </article>
          </li>
        );
      })}
    </ul>
  );
}
