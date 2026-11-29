import { useId, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { Pagination } from "@/components/Pagination";
import { ModerationTabs } from "@/features/moderation/components/ModerationTabs";
import { ReportedActivityList } from "@/features/moderation/components/ReportedActivityList";
import { ModerationDecisionModal } from "@/features/moderation/components/ModerationDecisionModal";
import { useReportedActivities } from "@/features/moderation/useReportedActivities";
import { useAuth } from "@/hooks/useAuth";
import type {
  ModerationVerdict,
  ReportedActivity,
} from "@/services/contracts/moderation";
import bgDashboard from "@/assets/bg.svg";
import { PageTitle } from "../components/PageTitle";

/**
 * Moderation queue restricted to managers (`isManager`).
 *
 * Authentication is enforced by `ProtectedRoute`; manager authorization is
 * enforced by the API (`403` renders a pt-BR permission message with no data).
 */
export function ModerationPage() {
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
    tab,
    page,
    totalPages,
    data,
    isLoading,
    error,
    selectTab,
    goToPage,
    retry,
    removeOpenActivity,
  } = useReportedActivities();
  const { user } = useAuth();

  const [pendingDecision, setPendingDecision] = useState<{
    item: ReportedActivity;
    verdict: ModerationVerdict;
  } | null>(null);

  const restoreFocusAfterRemoval = () => {
    requestAnimationFrame(() => {
      const nextCard =
        containerRef.current?.querySelector<HTMLElement>("[data-report-card]");
      if (nextCard) {
        nextCard.focus();
        return;
      }

      document.getElementById(`moderation-tab-${tab}`)?.focus();
    });
  };

  const handleDecided = (activityId: string) => {
    setPendingDecision(null);
    removeOpenActivity(activityId);
    toast.success("Decisão registrada.");
    restoreFocusAfterRemoval();
  };

  const handleStale = (message: string) => {
    setPendingDecision(null);
    toast.info(message);
    retry();
  };

  const emptyMessage =
    tab === "open"
      ? "Nenhuma ação com denúncias abertas."
      : "Nenhuma ação decidida.";

  return (
    <>
      <PageTitle title="Denúncias" />
      <div
        className="w-full flex-1"
        style={{
          backgroundImage: `url(${bgDashboard})`,
          backgroundPosition: "top center",
          backgroundRepeat: "no-repeat",
          backgroundSize: "cover",
        }}
      >
        <div ref={containerRef} className="page-container py-8">
          <div className="bg-white rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
            <h1 className="text-2xl font-bold text-gray-900">
              Moderação de denúncias
            </h1>

            {error?.isForbidden ? (
              <div role="alert">
                <Alert type="error" message={error.message} />
              </div>
            ) : (
              <>
                <ModerationTabs
                  activeTab={tab}
                  onChange={selectTab}
                  panelId={panelId}
                />

                <div
                  id={panelId}
                  role="tabpanel"
                  aria-labelledby={`moderation-tab-${tab}`}
                  className="space-y-6"
                >
                  {isLoading && (
                    <p
                      className="text-gray-500 text-center py-12"
                      role="status"
                    >
                      Carregando ações denunciadas…
                    </p>
                  )}

                  {!isLoading && error && (
                    <div className="space-y-4" role="alert">
                      <Alert type="error" message={error.message} />
                      {error.canRetry && (
                        <Button variant="secondary" size="md" onClick={retry}>
                          Tentar novamente
                        </Button>
                      )}
                    </div>
                  )}

                  {!isLoading && !error && data && (
                    <>
                      {data.items.length === 0 ? (
                        <div className="text-center py-16 text-gray-500">
                          <p className="text-lg font-medium">{emptyMessage}</p>
                        </div>
                      ) : (
                        <>
                          <ReportedActivityList
                            items={data.items}
                            currentUserId={user?.id}
                            onDecide={
                              tab === "open"
                                ? (item, verdict) =>
                                    setPendingDecision({ item, verdict })
                                : undefined
                            }
                          />

                          <Pagination
                            page={page}
                            totalPages={totalPages}
                            onPageChange={goToPage}
                          />
                        </>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {pendingDecision && (
        <ModerationDecisionModal
          item={pendingDecision.item}
          verdict={pendingDecision.verdict}
          onClose={() => setPendingDecision(null)}
          onDecided={() => handleDecided(pendingDecision.item.activity.id)}
          onStale={handleStale}
          getFallbackFocus={() =>
            document.getElementById(`moderation-tab-${tab}`)
          }
        />
      )}
    </>
  );
}
