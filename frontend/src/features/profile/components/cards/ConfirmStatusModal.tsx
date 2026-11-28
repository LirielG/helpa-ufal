import { useId } from "react";
import {
  Calendar,
  MapPin,
  Clock,
  Check,
  X,
  Play,
  type LucideIcon,
} from "lucide-react";
import type { ActivityStatusTransition, UserActivity } from "../../types";
import { formatWorkloadHours } from "@/utils";
import { Button } from "@/components/Button";
import { Modal, ModalConfirmation, ModalNotice } from "@/components/Modal";

const STATUS_MODAL_COPY: Record<
  ActivityStatusTransition,
  {
    title: string;
    subtitle: string;
    body: string;
    backOut: string;
  }
> = {
  IN_PROGRESS: {
    title: "Iniciar ação",
    subtitle: "Você está prestes a iniciar a ação:",
    body: "A ação passa a constar como em andamento. Novas inscrições deixam de ser aceitas.",
    backOut: "Voltar",
  },
  COMPLETED: {
    title: "Concluir ação",
    subtitle: "Você está prestes a confirmar a conclusão da ação:",
    body: "Depois de concluída, a ação não poderá voltar a ficar em andamento.",
    backOut: "Voltar",
  },
  CANCELLED: {
    // The cancel title must not be "Confirmar cancelamento", which the enrollment
    // cancellation modal uses.
    title: "Cancelar ação",
    subtitle: "Você está prestes a cancelar a ação:",
    body: "A ação continuará visível, marcada como cancelada, e não poderá ser reaberta. Os inscritos não serão avisados automaticamente.",
    backOut: "Manter ação",
  },
};

const STATUS_MODAL_ICONS: Record<
  ActivityStatusTransition,
  { icon: LucideIcon; tone: "danger" | "neutral" | "success" }
> = {
  IN_PROGRESS: { icon: Play, tone: "neutral" },
  COMPLETED: { icon: Check, tone: "success" },
  CANCELLED: { icon: X, tone: "danger" },
};

type ConfirmStatusModalProps = {
  activity: UserActivity;
  pendingStatus: ActivityStatusTransition;
  isLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmStatusModal({
  activity,
  pendingStatus,
  isLoading,
  onConfirm,
  onCancel,
}: ConfirmStatusModalProps) {
  const titleId = useId();
  const copy = STATUS_MODAL_COPY[pendingStatus];
  const workloadHours = activity.action.details?.workloadHours;

  return (
    <Modal onClose={onCancel} closeDisabled={isLoading} labelledBy={titleId}>
      <ModalConfirmation
        icon={STATUS_MODAL_ICONS[pendingStatus].icon}
        tone={STATUS_MODAL_ICONS[pendingStatus].tone}
        titleId={titleId}
        title={copy.title}
        description={copy.subtitle}
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onCancel}
              disabled={isLoading}
            >
              {copy.backOut}
            </Button>
            <Button
              type="button"
              variant={pendingStatus === "CANCELLED" ? "danger" : "primary"}
              size="md"
              onClick={onConfirm}
              disabled={isLoading}
            >
              {copy.title}
            </Button>
          </>
        }
      >
        <div className="bg-gray-100/80 rounded-xl p-4 w-full text-left flex flex-col gap-2">
          <h3 className="font-bold text-[#0A2540] text-sm">
            {activity.action.title}
          </h3>
          <div className="flex flex-col gap-1 text-xs text-gray-700 font-medium">
            <span className="flex items-center gap-2">
              <Calendar className="size-3.5 text-gray-800" />
              {activity.date}
            </span>
            <span className="flex items-center gap-2">
              <MapPin className="size-3.5 text-gray-800" />
              {activity.location}
            </span>
            {workloadHours !== undefined && (
              <span className="flex items-center gap-2">
                <Clock className="size-3.5 text-gray-800" />
                {formatWorkloadHours(workloadHours)}
              </span>
            )}
          </div>
        </div>

        <ModalNotice>{copy.body}</ModalNotice>
      </ModalConfirmation>
    </Modal>
  );
}
