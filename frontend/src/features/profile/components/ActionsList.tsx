import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/Button";
import { useNavigate, useSearchParams } from "react-router";
import type { UserActivity, UserActivityList } from "../types";
import { EnrolledCard } from "./cards/EnrolledCard";
import { CompletedCard } from "./cards/CompletedCard";
import { ManagedCard } from "./cards/ManagedCard";
import { fetchUserActivities } from "../services";
import {
  ACTIVITY_LIST_TITLES,
  DEFAULT_ACTIVITY_STATUS,
  isActivityStatus,
} from "../constants";
import { useActionRegister } from "../../../hooks/useActionRegister";
import { EmptyActionsList } from "./EmptyActionsList";
import { Pagination } from "../../../components/Pagination";
import { PageTitle } from "../../../components/PageTitle";
import { CompletedCertificatesNotice } from "./CompletedCertificatesNotice";
import { LoadingStatus } from "@/components/LoadingStatus";
import { Skeleton } from "@/components/Skeleton";

interface ActionsListProps {
  /**
   * A list of its own page, such as /my-certificates. Without it, the list is
   * the /my-activities sub-tab named by ?filter=.
   */
  list?: "certified";
}

export function ActionsList({ list }: ActionsListProps = {}) {
  const navigate = useNavigate();
  const { openRegisterModal, setOnSuccessCallback } = useActionRegister();
  const [searchParams, setSearchParams] = useSearchParams();
  const filterParam = searchParams.get("filter");
  const activeSubTab: UserActivityList =
    list ??
    (isActivityStatus(filterParam) ? filterParam : DEFAULT_ACTIVITY_STATUS);
  const [activities, setActivities] = useState<UserActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [pagedSubTab, setPagedSubTab] = useState(activeSubTab);

  useEffect(() => {
    if (list) return;

    if (!filterParam || !isActivityStatus(filterParam)) {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set("filter", DEFAULT_ACTIVITY_STATUS);
          return next;
        },
        { replace: true },
      );
    }
  }, [list, filterParam, setSearchParams]);

  // The sub-tab lives in the URL, so it changes one render after the click
  // (or with no click at all, on browser Back). Resetting while rendering, not
  // in the click handler, keeps the old sub-tab from being fetched again at
  // page one, and keeps its items from rendering for one frame with the new
  // sub-tab's cards and controls.
  if (pagedSubTab !== activeSubTab) {
    setPagedSubTab(activeSubTab);
    setPage(1);
    setTotalPages(1);
    setActivities([]);
    setError(null);
    setIsLoading(true);
  }

  const reloadActivities = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadCount((count) => count + 1);
  }, []);

  useEffect(() => {
    // Abandoned requests must not change the current page, error, or loading.
    let isCurrent = true;

    const load = async () => {
      try {
        const list = await fetchUserActivities(activeSubTab, page);

        if (isCurrent) {
          if (list.items.length === 0 && page > 1) {
            setPage(page - 1);
            return;
          }

          setActivities(list.items);
          setTotalPages(list.totalPages);
          setError(null);
          setIsLoading(false);
        }
      } catch {
        if (isCurrent) {
          setError("Não foi possível carregar as atividades. Tente novamente.");
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      isCurrent = false;
    };
  }, [activeSubTab, page, reloadCount]);

  useEffect(() => {
    if (activeSubTab === "managed") {
      setOnSuccessCallback(reloadActivities);

      return () => {
        setOnSuccessCallback(undefined);
      };
    }
  }, [activeSubTab, setOnSuccessCallback, reloadActivities]);

  const handleEdit = (id: string) => navigate(`/activity/${id}/edit`);

  const handleManageEnrollments = (id: string) =>
    navigate(`/activity/${id}/enrollments`);

  const selectPage = (nextPage: number) => {
    if (nextPage === page) return;

    setError(null);
    setIsLoading(true);
    setPage(nextPage);
  };

  const isManaged = activeSubTab === "managed";

  return (
    <div className="space-y-6">
      <PageTitle title={ACTIVITY_LIST_TITLES[activeSubTab]} />
      <h1 className="text-xl sm:text-2xl font-bold text-[#000A1E]">
        {ACTIVITY_LIST_TITLES[activeSubTab]}
      </h1>

      <LoadingStatus isLoading={isLoading} message="Carregando atividades..." />

      <div aria-busy={isLoading} className="space-y-6">
        {isLoading && <ActionsListSkeleton managed={isManaged} />}

        {!isLoading && error && (
          <div className="text-center py-8 space-y-4">
            <p role="alert" className="text-red-600">
              {error}
            </p>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={reloadActivities}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {!isLoading && !error && (
          <>
            {activities.length === 0 ? (
              <EmptyActionsList
                subTab={activeSubTab}
                onNavigate={(route) => navigate(route)}
                onOpenRegisterModal={openRegisterModal}
              />
            ) : (
              <div
                className={
                  isManaged
                    ? "flex flex-col gap-4"
                    : "grid grid-cols-1 md:grid-cols-2 gap-4"
                }
              >
                {activities.map((activity) => {
                  if (
                    activeSubTab === "completed" ||
                    activeSubTab === "certified"
                  ) {
                    return (
                      <CompletedCard
                        key={activity.action.id}
                        activity={activity}
                      />
                    );
                  }

                  if (activeSubTab === "managed") {
                    return (
                      <ManagedCard
                        key={activity.action.id}
                        activity={activity}
                        onEdit={handleEdit}
                        onManageEnrollments={handleManageEnrollments}
                        onDelete={reloadActivities}
                        onActivityRemoved={reloadActivities}
                      />
                    );
                  }

                  return (
                    <EnrolledCard
                      key={activity.action.id}
                      activity={activity}
                      onCancelled={reloadActivities}
                    />
                  );
                })}
              </div>
            )}

            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={selectPage}
            />

            {activeSubTab === "completed" && <CompletedCertificatesNotice />}
          </>
        )}
      </div>
    </div>
  );
}

/** Same columns and card frame as the list it stands in for. */
function ActionsListSkeleton({ managed }: { managed: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={
        managed
          ? "flex flex-col gap-4"
          : "grid grid-cols-1 md:grid-cols-2 gap-4"
      }
    >
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="bg-white border border-gray-100 rounded-2xl shadow-sm overflow-hidden flex flex-col"
        >
          <Skeleton radius="none" className="h-48 w-full" />
          <div className="p-5 flex flex-col gap-3">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
