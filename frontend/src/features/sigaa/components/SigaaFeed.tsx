import { useCallback, useEffect, useState } from "react";
import { Pagination } from "../../../components/Pagination";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { ALL_OPTION, DEFAULT_SIGAA_ORDER } from "../constants";
import { fetchSigaaActivities, fetchSigaaFilterOptions } from "../services";
import type {
  SigaaActivity,
  SigaaFeedFilters,
  SigaaFilterOptions,
} from "../types";
import { SigaaActivityRow } from "./SigaaActivityRow";
import { FeedFallback } from "../../../components/FeedFallback";
import { SigaaFilterBar } from "./SigaaFilterBar";
import { SigaaListSkeleton } from "./SigaaListSkeleton";

interface SigaaFeedProps {
  onExploreHelpa: () => void;
  onErrorChange?: (hasError: boolean) => void;
  /** Tests pass 0 to skip fake timers; the UI keeps the typing debounce. */
  debounceMs?: number;
}

const SIGAA_COPY = {
  error: {
    eyebrow: "Falha ao carregar",
    title: "Não foi possível carregar as ações do SIGAA",
    description:
      "Tente novamente em instantes. As ações da comunidade no Helpa continuam disponíveis.",
  },
  empty: {
    eyebrow: "Nenhum resultado",
    title: "Nenhuma ação do SIGAA encontrada",
    description:
      "Nenhuma ação corresponde a esses filtros. Tente ajustar a busca.",
  },
  retry: "Tentar de novo",
  exploreHelpa: "Explorar ações no Helpa",
} as const;

const INITIAL_FILTERS: SigaaFeedFilters = {
  search: "",
  type: ALL_OPTION,
  department: ALL_OPTION,
  order: DEFAULT_SIGAA_ORDER,
};

const NO_OPTIONS: SigaaFilterOptions = { types: [], departments: [] };

type LoadedPage = {
  key: string;
  items: SigaaActivity[];
  totalPages: number;
};

export function SigaaFeed({
  onExploreHelpa,
  onErrorChange,
  debounceMs = 400,
}: SigaaFeedProps) {
  const [filters, setFilters] = useState<SigaaFeedFilters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);

  const [options, setOptions] = useState<SigaaFilterOptions>(NO_OPTIONS);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);

  const [loaded, setLoaded] = useState<LoadedPage | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const { type, department, order } = filters;
  const search = useDebouncedValue(filters.search, debounceMs);

  // Identifies the request the screen is currently showing. Loading and staleness
  // are derived from it instead of being set up front, so a response that belongs
  // to an abandoned filter can never overwrite a newer one.
  const queryKey = JSON.stringify([
    search,
    type,
    department,
    order,
    page,
    attempt,
  ]);

  const isLoading = loaded?.key !== queryKey && failedKey !== queryKey;
  const hasError = failedKey === queryKey;

  const handleFilterChange = useCallback(
    (key: keyof SigaaFeedFilters, value: string) => {
      setFilters((previous) => ({ ...previous, [key]: value }));
      setPage(1);
    },
    [],
  );

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  // Failing options leave the selects disabled; the list is fetched regardless,
  // because with no filter applied the API still answers with everything.
  useEffect(() => {
    let active = true;

    fetchSigaaFilterOptions()
      .then((result) => {
        if (active) setOptions(result);
      })
      .catch(() => {
        if (active) setOptions(NO_OPTIONS);
      })
      .finally(() => {
        if (active) setIsLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    fetchSigaaActivities({ search, type, department, order }, page)
      .then((result) => {
        if (!active) return;
        setLoaded({
          key: queryKey,
          items: result.items,
          totalPages: result.totalPages,
        });
        onErrorChange?.(false);
      })
      .catch(() => {
        if (!active) return;
        setFailedKey(queryKey);
        onErrorChange?.(true);
      });

    return () => {
      active = false;
    };
  }, [queryKey, search, type, department, order, page, onErrorChange]);

  const activities = loaded?.key === queryKey ? loaded.items : [];
  const totalPages = loaded?.totalPages ?? 1;

  return (
    <div className="flex flex-col gap-8">
      <SigaaFilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        options={options}
        isLoadingOptions={isLoadingOptions}
        hasError={hasError}
      />

      {/* Kept outside the busy region and always mounted: screen readers hold
          back announcements inside aria-busy, and a live region inserted
          together with its text is often not announced at all. */}
      <p role="status" className="sr-only">
        {isLoading ? "Buscando ações do SIGAA..." : ""}
      </p>

      <div aria-busy={isLoading} className="flex flex-col gap-8">
        {isLoading && <SigaaListSkeleton />}

        {!isLoading && hasError && (
          <FeedFallback
            variant="error"
            eyebrow={SIGAA_COPY.error.eyebrow}
            title={SIGAA_COPY.error.title}
            description={SIGAA_COPY.error.description}
            primaryAction={{
              label: SIGAA_COPY.retry,
              onClick: retry,
            }}
            secondaryAction={{
              label: SIGAA_COPY.exploreHelpa,
              onClick: onExploreHelpa,
            }}
          />
        )}

        {!isLoading && !hasError && activities.length === 0 && (
          <FeedFallback
            variant="empty"
            eyebrow={SIGAA_COPY.empty.eyebrow}
            title={SIGAA_COPY.empty.title}
            description={SIGAA_COPY.empty.description}
            secondaryAction={{
              label: SIGAA_COPY.exploreHelpa,
              onClick: onExploreHelpa,
            }}
          />
        )}

        {!isLoading && !hasError && activities.length > 0 && (
          <>
            <ul className="flex flex-col gap-4">
              {activities.map((activity) => (
                <SigaaActivityRow key={activity.id} activity={activity} />
              ))}
            </ul>

            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
}
