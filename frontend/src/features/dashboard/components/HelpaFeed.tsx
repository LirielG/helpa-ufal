import { Pagination } from "../../../components/Pagination";
import type { ActivityListItem } from "@/services/contracts/activity";
import type { FilterOptions } from "../types";
import { ActionGrid } from "./ActionGrid";
import { FilterBar } from "./FilterBar";
import { FeedFallback } from "../../../components/FeedFallback";
import { DEFAULT_STATUS_FILTER } from "../constants";
import { LoadingStatus } from "@/components/LoadingStatus";
import { Skeleton } from "@/components/Skeleton";

interface HelpaFeedProps {
  actions: ActivityListItem[];
  filters: FilterOptions;
  onFilterChange: (key: keyof FilterOptions, value: string) => void;
  onResetFilters: () => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  hasError: boolean;
  onRetry: () => void;
}

const HELPA_FEED_COPY = {
  error: {
    eyebrow: "Falha ao carregar",
    title: "Não foi possível carregar as ações",
    description: "Verifique sua conexão e tente novamente em instantes.",
  },
  emptyFiltered: {
    eyebrow: "Nenhum resultado",
    title: "Nenhuma ação encontrada",
    description: "Nenhuma ação corresponde a esses filtros.",
  },
  emptyUnfiltered: {
    eyebrow: "Nenhum resultado",
    title: "Nenhuma ação cadastrada",
    description: "Ainda não há ações publicadas no Helpa.",
  },
  searchDescription: (term: string) =>
    `Nenhuma ação encontrada para "${term}".`,
  retry: "Tentar de novo",
  clearFilters: "Limpar filtros",
} as const;

export function HelpaFeed({
  actions,
  filters,
  onFilterChange,
  onResetFilters,
  page,
  totalPages,
  onPageChange,
  isLoading,
  hasError,
  onRetry,
}: HelpaFeedProps) {
  const search = filters.search?.trim();

  const hasActiveFilters =
    Boolean(search) ||
    filters.area !== "all" ||
    filters.actionType !== "all" ||
    filters.status !== DEFAULT_STATUS_FILTER;

  const emptyCopy = hasActiveFilters
    ? HELPA_FEED_COPY.emptyFiltered
    : HELPA_FEED_COPY.emptyUnfiltered;

  return (
    <div className="flex flex-col gap-8">
      <FilterBar filters={filters} onFilterChange={onFilterChange} />

      <LoadingStatus isLoading={isLoading} message="Buscando ações..." />

      <div aria-busy={isLoading} className="flex flex-col gap-8">
        {isLoading && <HelpaFeedSkeleton />}

        {!isLoading && hasError && (
          <FeedFallback
            variant="error"
            eyebrow={HELPA_FEED_COPY.error.eyebrow}
            title={HELPA_FEED_COPY.error.title}
            description={HELPA_FEED_COPY.error.description}
            primaryAction={{ label: HELPA_FEED_COPY.retry, onClick: onRetry }}
          />
        )}

        {!isLoading && !hasError && actions.length === 0 && (
          <FeedFallback
            variant="empty"
            eyebrow={emptyCopy.eyebrow}
            title={emptyCopy.title}
            description={
              search
                ? HELPA_FEED_COPY.searchDescription(search)
                : emptyCopy.description
            }
            primaryAction={
              hasActiveFilters
                ? {
                    label: HELPA_FEED_COPY.clearFilters,
                    onClick: onResetFilters,
                  }
                : undefined
            }
          />
        )}

        {!isLoading && !hasError && actions.length > 0 && (
          <>
            <ActionGrid actions={actions} />
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={onPageChange}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** Same grid and card frame as ActionGrid, two rows deep at its widest. */
function HelpaFeedSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 w-full"
    >
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="bg-white rounded-lg shadow-md overflow-hidden flex flex-col"
        >
          <Skeleton radius="none" className="h-48 w-full" />
          <div className="p-4 flex flex-col gap-3">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
