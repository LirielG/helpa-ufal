import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import type {
  ListReportedActivitiesResponse,
  ReportedActivityStatus,
} from "@/services/contracts/moderation";
import {
  fetchReportedActivities,
  REPORTED_ACTIVITIES_PAGE_LIMIT,
} from "./services";
import { resolveReportsListError, type ReportsListError } from "./errors";

export type ModerationTab = ReportedActivityStatus;

/**
 * Manages the paginated queue of reported activities across the "open" and
 * "decided" tabs (`status` of `GET /reported-activities`).
 *
 * Every tab switch triggers a fresh request instead of filtering in memory.
 */
export function useReportedActivities() {
  const [tab, setTab] = useState<ModerationTab>("open");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListReportedActivitiesResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<ReportsListError | null>(null);

  // Mirrors of the state above, written together with it. A decision modal
  // calls `removeOpenActivity` from the render in which its request started,
  // so reading state from that closure could undo a refetch that settled in
  // the meantime.
  const tabRef = useRef(tab);
  const pageRef = useRef(page);
  const dataRef = useRef(data);

  const commitTab = useCallback((next: ModerationTab) => {
    tabRef.current = next;
    setTab(next);
  }, []);
  const commitPage = useCallback((next: number) => {
    pageRef.current = next;
    setPage(next);
  }, []);
  const commitData = useCallback(
    (next: ListReportedActivitiesResponse | null) => {
      dataRef.current = next;
      setData(next);
    },
    [],
  );

  // Overlapping tab/page switches can settle out of order; only the latest
  // request may update the screen.
  const latestRequest = useRef(0);
  // Whether the latest request is still in flight. A removal that happens
  // meanwhile must trigger a new fetch, otherwise the pending response could
  // bring the removed activity back or a needed backfill could be lost.
  const isFetching = useRef(false);

  const runLoad = useCallback(
    async (
      targetTab: ModerationTab,
      targetPage: number,
      options: { clearCurrentData?: boolean; silent?: boolean } = {},
    ) => {
      const { clearCurrentData = false, silent = false } = options;

      latestRequest.current += 1;
      const requestId = latestRequest.current;
      const isCurrent = () => requestId === latestRequest.current;

      isFetching.current = true;
      commitTab(targetTab);
      commitPage(targetPage);
      if (clearCurrentData) commitData(null);
      if (!silent) {
        setIsLoading(true);
        setError(null);
      }

      const load = (pageToLoad: number) =>
        fetchReportedActivities({
          status: targetTab,
          page: pageToLoad,
          limit: REPORTED_ACTIVITIES_PAGE_LIMIT,
        });

      try {
        let response = await load(targetPage);
        if (!isCurrent()) return;

        // The queue may have shrunk (e.g. another manager decided on activities)
        // so that the requested page no longer exists; fall back to the last
        // page that still holds items.
        if (
          response.items.length === 0 &&
          response.total > 0 &&
          targetPage > response.totalPages
        ) {
          commitPage(response.totalPages);
          response = await load(response.totalPages);
          if (!isCurrent()) return;
        }

        setError(null);
        commitData(response);
      } catch (err) {
        if (!isCurrent()) return;

        const resolved = resolveReportsListError(err);
        // A silent refetch only tops up a list that is already correct, so a
        // transient failure must not replace that list with the error alert.
        // Errors that retrying won't fix (403, 404) still take over the page.
        if (silent && resolved?.canRetry !== false) {
          if (resolved) toast.error(resolved.message);
          return;
        }
        setError(resolved);
      } finally {
        if (isCurrent()) {
          isFetching.current = false;
          setIsLoading(false);
        }
      }
    },
    [commitTab, commitPage, commitData],
  );

  useEffect(() => {
    async function initialLoad() {
      await runLoad("open", 1);
    }

    void initialLoad();

    return () => {
      latestRequest.current += 1;
    };
  }, [runLoad]);

  const selectTab = useCallback(
    (nextTab: ModerationTab) => {
      if (nextTab === tab) return;
      void runLoad(nextTab, 1, { clearCurrentData: true });
    },
    [tab, runLoad],
  );

  const goToPage = useCallback(
    (targetPage: number) => {
      void runLoad(tab, targetPage);
    },
    [tab, runLoad],
  );

  const retry = useCallback(() => {
    void runLoad(tab, page);
  }, [tab, page, runLoad]);

  /**
   * Drops an activity from the open tab right away, without a loading state.
   *
   * Removing an item shifts the server-side offset: the first activity of the
   * next page moves into the current one, even though it was never loaded.
   * So, whenever later pages exist (or a fetch is still in flight), the
   * current page is refetched silently to backfill it and to sync
   * `total`/`totalPages` with the server. On the last page the local removal
   * is already accurate and no request is made, unless the page becomes
   * empty, in which case the previous page is loaded.
   */
  const removeOpenActivity = useCallback(
    (activityId: string) => {
      const data = dataRef.current;
      const page = pageRef.current;
      const tab = tabRef.current;
      if (
        !data ||
        !data.items.some((item) => item.activity.id === activityId)
      ) {
        return;
      }

      const nextItems = data.items.filter(
        (item) => item.activity.id !== activityId,
      );
      const nextTotal = Math.max(0, data.total - 1);
      const nextTotalPages = Math.max(1, Math.ceil(nextTotal / data.limit));
      const hasLaterPages = page < data.totalPages;

      if (nextItems.length === 0 && page > 1 && nextTotal > 0) {
        void runLoad(tab, page - 1);
        return;
      }

      commitData({
        ...data,
        items: nextItems,
        total: nextTotal,
        totalPages: nextTotalPages,
      });

      if (hasLaterPages || isFetching.current) {
        void runLoad(tab, page, { silent: true });
      }
    },
    [runLoad, commitData],
  );

  const totalPages = data?.totalPages ?? 0;

  return {
    tab,
    page,
    totalPages,
    data,
    isLoading,
    error,
    selectTab,
    goToPage,
    /** Also used to resync the page after the server rejects a stale decision. */
    retry,
    removeOpenActivity,
  };
}
