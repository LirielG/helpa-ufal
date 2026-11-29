import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useParams, useNavigate } from "react-router";
import { Button } from "../components/Button";
import { BackLink } from "../components/BackLink";
import { Alert } from "../components/Alert";
import { ActionHero } from "../features/action-detail/components/ActionHero";
import { ActionDescription } from "../features/action-detail/components/ActionDescription";
import { ActionInfoCard } from "../features/action-detail/components/ActionInfoCard";
import { EnrollmentModal } from "../features/action-detail/components/EnrollmentModal";
import { CancelEnrollmentModal } from "../features/action-detail/components/CancelEnrollmentModal";
import { EnrollmentActions } from "../features/action-detail/components/EnrollmentActions";
import { GuestEnrollmentActions } from "../features/action-detail/components/GuestEnrollmentActions";
import { ModerationNotice } from "../features/action-detail/components/ModerationNotice";
import { getActionById } from "../features/action-detail/services";
import { ReportActionButton } from "../features/report/components/ReportActionButton";
import { ReportActionModal } from "../features/report/ReportActionModal";
import { useAuth } from "../hooks/useAuth";
import { PageBackground } from "@/components/PageBackground";
import { LoadingStatus } from "@/components/LoadingStatus";
import { Skeleton } from "@/components/Skeleton";
import type { Activity } from "@/services/contracts/activity";
import {
  ACTIVITY_REMOVED_MESSAGE,
  ApiError,
  isActivityRemoved,
} from "@/services/apiError";
import { PageTitle } from "../components/PageTitle";

export function ActionDetail() {
  const { id } = useParams<{ id: string }>();

  // A link from one action to another keeps this route element mounted; the
  // key starts the page over, so the previous action (and its title in the
  // tab) doesn't linger while the new one loads.
  return <ActionDetailView key={id} id={id} />;
}

function ActionDetailView({ id }: { id: string | undefined }) {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  const [action, setAction] = useState<Activity | null>(null);
  const [isLoading, setIsLoading] = useState(!!id);
  const [error, setError] = useState<string | null>(null);
  // The API answers 410 instead of the action to anyone but its author and
  // managers, so the page has nothing of the action to show.
  const [isRemoved, setIsRemoved] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  // No route tells whether the user already reported this action, so this
  // only reflects what happened while the page is open; a reload falls back
  // to the 409 shown by the modal.
  const [isReported, setIsReported] = useState(false);

  // Stable references: the modal's effect depends on onClose.
  const closeReportModal = useCallback(() => setShowReportModal(false), []);
  const markReported = useCallback(() => setIsReported(true), []);

  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  const getFallbackFocus = useCallback(() => {
    const canFocus = (el: HTMLElement | null): el is HTMLElement =>
      !!el &&
      !el.matches(":disabled") &&
      getComputedStyle(el).display !== "none";

    return canFocus(cancelButtonRef.current)
      ? cancelButtonRef.current
      : titleRef.current;
  }, []);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;

    getActionById(id)
      .then((data) => {
        if (isMounted) setAction(data);
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (error instanceof ApiError && error.status === 401) return;
        if (isActivityRemoved(error)) {
          setIsRemoved(true);
          return;
        }

        const notFound = error instanceof ApiError && error.status === 404;
        setCanRetry(!notFound);
        setError(
          notFound
            ? "Ação não encontrada."
            : "Não foi possível carregar a ação. Verifique sua conexão e tente novamente.",
        );
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, loadAttempt]);

  const retryLoad = () => {
    setError(null);
    setCanRetry(false);
    setIsLoading(true);
    setLoadAttempt((attempt) => attempt + 1);
  };

  const restoreEnrollmentFocus = useRef(false);

  // The server is the source of the slots and of enrollmentStatus, so both
  // enrolling and cancelling refetch instead of patching the local copy.
  const refreshAction = async () => {
    if (!id) return;
    try {
      const updatedAction = await getActionById(id);
      setAction(updatedAction);
      setIsRemoved(false);
    } catch (error) {
      restoreEnrollmentFocus.current = false;
      if (isActivityRemoved(error)) {
        setAction(null);
        setIsRemoved(true);
      }
      // Any other failure must not erase the action after a completed enrollment change.
    }
  };

  // The modal already told the user. The page turns into the removed one
  // right away, so a failed refetch cannot leave controls that only answer
  // 410 again; a refetch that succeeds brings the author and managers back
  // to the action with its moderation notice.
  const handleRemovedByModeration = () => {
    setShowModal(false);
    setShowCancelModal(false);
    setShowReportModal(false);
    setAction(null);
    setIsRemoved(true);
    void refreshAction();
  };

  const handleEnrollmentSuccess = () => {
    restoreEnrollmentFocus.current = true;
    void refreshAction();
  };

  useEffect(() => {
    if (!restoreEnrollmentFocus.current || !action) return;
    restoreEnrollmentFocus.current = false;
    if (document.activeElement === document.body) {
      getFallbackFocus()?.focus();
    }
  }, [action, getFallbackFocus]);

  const handleCancelled = () => {
    setShowCancelModal(false);
    void refreshAction();
  };

  const handleActivityRemoved = () => {
    setShowCancelModal(false);
    setAction(null);
    setError("Esta ação não existe mais.");
  };

  const isModerated = Boolean(action?.moderation);

  // Convenience only: GET /activities/:id/enrollments still enforces this on
  // the server, and EnrollmentsPage handles a 403 if the stored role is stale.
  // It also answers 410 for a removed action, even to its author.
  const canViewEnrollments = Boolean(
    action &&
    !isModerated &&
    user &&
    (user.id === action.authorId || user.isManager),
  );

  return (
    <>
      <PageTitle
        title={isRemoved ? "Ação removida" : (action?.title ?? "Ação")}
      />
      <LoadingStatus isLoading={isLoading} message="Carregando..." />
      {isLoading && <ActionDetailSkeleton />}

      {!isLoading && isRemoved && (
        <div className="max-w-2xl mx-auto px-4 py-12 flex flex-col items-start gap-4">
          <Alert type="warning" message={ACTIVITY_REMOVED_MESSAGE} />
          <Link
            to="/dashboard"
            className="px-4 py-3 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium transition"
          >
            Explorar ações
          </Link>
        </div>
      )}

      {!isLoading && error && (
        <div className="max-w-2xl mx-auto px-4 py-12">
          <Alert type="error" message={error} />
          <div className="mt-4 flex flex-wrap items-center gap-4">
            {canRetry && (
              <Button variant="primary" size="md" onClick={retryLoad}>
                Tentar novamente
              </Button>
            )}
            <BackLink />
          </div>
        </div>
      )}

      {!isLoading && action && (
        <>
          <ActionHero
            titleRef={titleRef}
            actionId={action.id}
            type={action.type}
            category={action.details?.area || action.type}
            title={action.title}
          />

          <PageBackground className="bg-white flex-1">
            <div className="page-container py-10 flex flex-col gap-8">
              {action.moderation && (
                <ModerationNotice moderation={action.moderation} />
              )}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 flex flex-col gap-8">
                  <ActionDescription
                    description={
                      action.details?.description || "Descrição não informada."
                    }
                  />
                  <ActionInfoCard action={action} />
                </div>

                <div className="lg:col-span-1 flex flex-col gap-4">
                  {/* Every write on a removed action answers 410. */}
                  {!isModerated &&
                    (isAuthenticated ? (
                      <EnrollmentActions
                        action={action}
                        cancelButtonRef={cancelButtonRef}
                        onEnroll={() => setShowModal(true)}
                        onCancel={() => setShowCancelModal(true)}
                      />
                    ) : (
                      <GuestEnrollmentActions action={action} />
                    ))}

                  {canViewEnrollments && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      onClick={() =>
                        navigate(`/activity/${action.id}/enrollments`)
                      }
                      className="rounded-xl"
                    >
                      Ver inscritos
                    </Button>
                  )}

                  {/* The API answers 401 to visitors and 403 to the author. */}
                  {!isModerated &&
                    isAuthenticated &&
                    user?.id !== action.authorId && (
                      <ReportActionButton
                        reported={isReported}
                        onClick={() => setShowReportModal(true)}
                        className="self-center"
                      />
                    )}
                </div>
              </div>
            </div>
          </PageBackground>

          {showModal && (
            <EnrollmentModal
              action={action}
              onClose={() => setShowModal(false)}
              onSuccess={handleEnrollmentSuccess}
              onRemovedByModeration={handleRemovedByModeration}
              getFallbackFocus={getFallbackFocus}
            />
          )}

          {showCancelModal && (
            <CancelEnrollmentModal
              action={action}
              onClose={() => setShowCancelModal(false)}
              onCancelled={handleCancelled}
              onActivityRemoved={handleActivityRemoved}
              onRemovedByModeration={handleRemovedByModeration}
              onActivityClosed={refreshAction}
            />
          )}

          <ReportActionModal
            open={showReportModal}
            actionId={action.id}
            onClose={closeReportModal}
            onReported={markReported}
            onRemovedByModeration={handleRemovedByModeration}
          />
        </>
      )}
    </>
  );
}

/** ActionHero's banner over the page's two-column grid. */
function ActionDetailSkeleton() {
  return (
    <div aria-busy="true" className="flex-1 flex flex-col">
      <div aria-hidden="true" className="flex-1 flex flex-col">
        <div className="relative w-full min-h-[clamp(16rem,35vh,24rem)] bg-gray-100 flex flex-col justify-end">
          <div className="page-container pt-6 pb-8 flex flex-col gap-3">
            <Skeleton radius="full" className="h-6 w-28" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        </div>

        <div className="flex-1 bg-white">
          <div className="page-container py-10 grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 flex flex-col gap-8">
              <div className="flex flex-col gap-3">
                <Skeleton className="h-7 w-40" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
              <Skeleton radius="xl" className="h-56 w-full" />
            </div>
            <div className="lg:col-span-1 flex flex-col gap-4">
              <Skeleton radius="xl" className="h-40 w-full" />
              <Skeleton radius="xl" className="h-12 w-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
