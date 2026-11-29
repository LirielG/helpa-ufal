import { useId, useState } from "react";
import { UserPlus } from "lucide-react";
import { Button } from "../../../components/Button";
import { ActionSummary } from "./ActionSummary";
import { Alert } from "../../../components/Alert";
import { enrollInAction } from "../services";
import { getEnrollmentErrorMessage } from "../errors";
import type { Activity } from "@/services/contracts/activity";
import {
  ACTIVITY_REMOVED_MESSAGE,
  ApiError,
  isActivityRemoved,
} from "../../../services/apiError";
import {
  Modal,
  ModalConfirmation,
  ModalNotice,
} from "../../../components/Modal";
import { toast } from "react-toastify";

type ModalStep = "confirm" | "loading" | "error";

interface EnrollmentModalProps {
  action: Activity;
  onClose: () => void;
  onSuccess?: () => void;
  /** The API refused with 410: the toast is shown; the caller reloads its data. */
  onRemovedByModeration?: () => void;
  getFallbackFocus?: () => HTMLElement | null;
}

export function EnrollmentModal({
  action,
  onClose,
  onSuccess,
  onRemovedByModeration,
  getFallbackFocus,
}: EnrollmentModalProps) {
  const titleId = useId();
  const [step, setStep] = useState<ModalStep>("confirm");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (isSubmitting) return; // Prevent double-click

    setIsSubmitting(true);
    setStep("loading");
    try {
      await enrollInAction(action.id);
    } catch (err) {
      if (isActivityRemoved(err)) {
        toast.error(ACTIVITY_REMOVED_MESSAGE);
        onRemovedByModeration?.();
        onClose();
        return;
      }

      let message: string | null = null;

      if (err instanceof ApiError) {
        message = getEnrollmentErrorMessage(err);
      } else {
        message = "Erro ao realizar inscrição. Tente novamente.";
      }

      // Don't show error for 401 (session middleware handles redirect)
      if (message !== null) {
        setErrorMessage(message);
        setStep("error");
      }
      return;
    } finally {
      setIsSubmitting(false);
    }

    toast.success("Inscrição realizada.");
    onSuccess?.();
    onClose();
  };

  const handleRetry = () => {
    setErrorMessage(null);
    setStep("confirm");
  };

  return (
    <Modal
      onClose={onClose}
      closeDisabled={isSubmitting}
      labelledBy={titleId}
      getFallbackFocus={getFallbackFocus}
    >
      {step === "error" ? (
        <div className="min-h-0 overflow-y-auto px-8 py-8 flex flex-col items-center gap-5 text-center">
          <h2 id={titleId} className="sr-only">
            Erro ao realizar inscrição
          </h2>
          <Alert
            type="error"
            message={errorMessage ?? "Erro ao realizar inscrição."}
            onClose={handleRetry}
          />
          <div className="flex gap-3 w-full">
            <Button
              variant="secondary"
              size="md"
              className="flex-1"
              onClick={onClose}
            >
              Fechar
            </Button>
            <Button
              variant="primary"
              size="md"
              className="flex-1"
              onClick={handleRetry}
            >
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : (
        <ModalConfirmation
          icon={UserPlus}
          tone="neutral"
          titleId={titleId}
          title="Confirmar inscrição"
          description="Você está prestes a se inscrever em:"
          actions={
            <>
              <Button
                variant="secondary"
                size="md"
                rounded
                disabled={step === "loading" || isSubmitting}
                onClick={onClose}
              >
                Cancelar
              </Button>
              <Button
                variant="primary"
                size="md"
                rounded
                disabled={isSubmitting}
                isLoading={step === "loading"}
                onClick={handleConfirm}
              >
                Confirmar
              </Button>
            </>
          }
        >
          <ActionSummary action={action} />
          <ModalNotice>
            Ao confirmar, você se compromete a participar da atividade.
            Certifique-se de estar disponível nas datas e horários informados.
          </ModalNotice>
        </ModalConfirmation>
      )}
    </Modal>
  );
}
