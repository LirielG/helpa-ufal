import { useState } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/Button";
import { BackLink } from "@/components/BackLink";
import { Alert } from "@/components/Alert";
import { Pagination } from "@/components/Pagination";
import { EnrollmentTable } from "@/features/enrollment-management/components/EnrollmentTable";
import { EnrollmentListHeader } from "@/features/enrollment-management/components/EnrollmentListHeader";
import { useEnrollments } from "@/features/enrollment-management/useEnrollments";
import { useEnrollmentActivity } from "@/features/enrollment-management/useEnrollmentActivity";
import { AttendanceModal } from "@/features/enrollment-management/components/AttendanceModal";
import type { EnrollmentListItem } from "@/services/contracts/enrollment";
import { PageTitle } from "../components/PageTitle";
import { PageBackground } from "@/components/PageBackground";
import { LoadingStatus } from "@/components/LoadingStatus";
import { Skeleton } from "@/components/Skeleton";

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

  return (
    <>
      <PageTitle title="Inscritos" />
      <PageBackground className="w-full flex-1">
        <div className="page-container py-10 space-y-6">
          <div className="flex items-center gap-4">
            <BackLink fallbackTo={id ? `/activity/${id}` : "/dashboard"} />
            <h1 className="text-2xl font-bold text-gray-900">Inscritos</h1>
          </div>

          {notice && <Alert type="warning" message={notice} />}

          <LoadingStatus
            isLoading={isLoading}
            message="Carregando inscritos…"
          />

          <div aria-busy={isLoading} className="space-y-6">
            {isLoading && <EnrollmentsSkeleton />}

            {!isLoading && error !== null && error !== undefined && (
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
                    <p className="text-lg font-medium">
                      Nenhum inscrito ainda.
                    </p>
                    <p className="text-sm mt-1">
                      Quando alguém se inscrever, aparecerá aqui.
                    </p>
                  </div>
                ) : (
                  <>
                    <EnrollmentTable
                      enrollments={data.items}
                      onHomologate={
                        workloadCeiling === undefined
                          ? undefined
                          : openHomologation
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
        </div>
      </PageBackground>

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
        />
      )}
    </>
  );
}

/** The list header and the table frame of EnrollmentTable, a few rows deep. */
function EnrollmentsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <div className="flex items-center gap-6 py-2">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="rounded-xl border border-gray-200 overflow-hidden">
        <div className="bg-gray-50 px-4 py-3">
          <Skeleton className="h-3 w-1/2" />
        </div>
        <div className="divide-y divide-gray-100 bg-white">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex items-center gap-6 px-4 py-3">
              <Skeleton className="h-4 w-1/4" />
              <Skeleton className="h-4 w-1/4" />
              <Skeleton className="h-4 w-1/6" />
              <Skeleton radius="full" className="h-5 w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
