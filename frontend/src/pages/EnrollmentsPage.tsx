import { useState } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/Button";
import { BackLink } from "@/components/BackLink";
import { Alert } from "@/components/Alert";
import { Pagination } from "@/components/Pagination";
import { EnrollmentTable } from "@/features/enrollment-management/components/EnrollmentTable";
import { EnrollmentListHeader } from "@/features/enrollment-management/components/EnrollmentListHeader";
import { useEnrollments } from "@/features/enrollment-management/useEnrollments";
import { useEnrollmentActivity } from "@/features/enrollment-management/useEnrollmentActivity";
import { AttendanceModal } from "@/features/enrollment-management/components/AttendanceModal";
import { ACTIVITY_REMOVED_MESSAGE } from "@/services/apiError";
import type { EnrollmentListItem } from "@/services/contracts/enrollment";
import { PageTitle } from "../components/PageTitle";

/**
 * Page that displays the list of volunteers enrolled in an activity.
 *
 * Access control: the route is ProtectedRoute — unauthenticated users are
 * redirected to login. Authorization (creator / manager only) is enforced
 * server-side; a 403 response shows a pt-BR permission message here.
 */
export function EnrollmentsPage() {
  const { id = "" } = useParams<{ id: string }>();

  // Two parallel requests: enrollments list + activity metadata (slots,
  // status and workload).
  const {
    data,
    page,
    totalPages,
    isLoading,
    error,
    removed,
    goToPage,
    applyAttendance,
  } = useEnrollments(id);
  const { activity, reload: reloadActivity } = useEnrollmentActivity(id);
  const [homologating, setHomologating] = useState<EnrollmentListItem | null>(
    null,
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Without the activity there is no status to check nor workload to cap the
  // hours, so the control stays hidden until both are known.
  const workloadCeiling =
    activity?.status === "COMPLETED"
      ? activity.details?.workloadHours
      : undefined;

  const openHomologation = (enrollment: EnrollmentListItem) => {
    setNotice(null);
    setHomologating(enrollment);
  };

  // The status or the enrollment changed since the list loaded: refetch both,
  // so the controls match what the server will accept.
  const handleStale = (message: string) => {
    setHomologating(null);
    setNotice(message);
    void goToPage(page);
    reloadActivity();
  };

  // The reload lands on the removed state; an earlier stale notice would only
  // contradict it.
  const handleRemoved = () => {
    setHomologating(null);
    setNotice(null);
    void goToPage(page);
  };

  return (
    <>
      <PageTitle title="Inscritos" />
      <div className="page-container py-10 space-y-6">
        <div className="flex items-center gap-4">
          <BackLink fallbackTo={id ? `/activity/${id}` : "/dashboard"} />
          <h1 className="text-2xl font-bold text-gray-900">Inscritos</h1>
        </div>

        {notice && <Alert type="warning" message={notice} />}

        {isLoading && (
          <p className="text-gray-500 text-center py-12" role="status">
            Carregando inscritos…
          </p>
        )}

        {!isLoading && removed && (
          <div className="flex flex-col items-start gap-4">
            <Alert type="warning" message={ACTIVITY_REMOVED_MESSAGE} />
            <Link
              to={`/activity/${id}`}
              className="px-4 py-3 rounded-lg bg-gray-200 hover:bg-gray-300 text-gray-800 font-medium transition"
            >
              Ver ação
            </Link>
          </div>
        )}

        {!isLoading && !removed && error !== null && error !== undefined && (
          <div className="space-y-4">
            <Alert type="error" message={error} />
            <Button
              variant="secondary"
              size="md"
              onClick={() => goToPage(page)}
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {!isLoading && error === null && data && (
          <>
            <EnrollmentListHeader
              total={data.total}
              totalPresent={data.totalPresent}
              slots={activity?.slots ?? null}
              availableSlots={activity?.availableSlots ?? null}
            />

            {data.items.length === 0 ? (
              <div className="text-center py-16 text-gray-500">
                <p className="text-lg font-medium">Nenhum inscrito ainda.</p>
                <p className="text-sm mt-1">
                  Quando alguém se inscrever, aparecerá aqui.
                </p>
              </div>
            ) : (
              <>
                <EnrollmentTable
                  enrollments={data.items}
                  onHomologate={
                    workloadCeiling === undefined ? undefined : openHomologation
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

      {homologating && workloadCeiling !== undefined && (
        <AttendanceModal
          enrollment={homologating}
          workloadCeiling={workloadCeiling}
          onClose={() => setHomologating(null)}
          onSaved={(updated) => {
            applyAttendance(updated);
            setHomologating(null);
          }}
          onStale={handleStale}
          onRemoved={handleRemoved}
        />
      )}
    </>
  );
}
