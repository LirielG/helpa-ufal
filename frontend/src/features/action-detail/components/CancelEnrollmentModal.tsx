import { useId, useRef, useState } from "react";
import { toast } from "react-toastify";
import { ACTIVITY_REMOVED_MESSAGE } from "@/services/apiError";
import { UserMinus } from "lucide-react";
import { Button } from "../../../components/Button";
import { ActionSummary } from "./ActionSummary";
import { cancelEnrollment } from "../services";
import { resolveCancellationError } from "../errors";
import type { Activity } from "@/services/contracts/activity";
import {
  Modal,
  ModalConfirmation,
  ModalNotice,
} from "../../../components/Modal";

interface CancelEnrollmentModalProps {
  action: Activity;
  onClose: () => void;
  /** The enrollment is no longer active, whether by this request or a concurrent one. */
  onCancelled: () => void;
  onActivityRemoved: () => void;
  /** The API refused with 410: the toast is shown; the caller reloads its data. */
  onRemovedByModeration: () => void;
  onActivityClosed: () => void;
}

export function CancelEnrollmentModal({
  action,
  onClose,
  onCancelled,
  onActivityRemoved,
  onRemovedByModeration,
  onActivityClosed,
}: CancelEnrollmentModalProps) {
  const titleId = useId();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // State alone lets a second click of a double click through before the
  // re-render disables the button.
  const inFlight = useRef(false);

  const handleConfirm = async () => {
    if (inFlight.current) return;

    inFlight.current = true;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await cancelEnrollment(action.id);
      toast.success("Inscrição cancelada.");
      onCancelled();
    } catch (err) {
      const resolution = resolveCancellationError(err);

      switch (resolution.kind) {
        case "alreadyCancelled":
          onCancelled();
          break;
        case "activityRemoved":
          onActivityRemoved();
          break;
        case "removedByModeration":
          toast.error(ACTIVITY_REMOVED_MESSAGE);
          onRemovedByModeration();
          break;
        case "sessionExpired":
          break;
        case "activityClosed":
          setErrorMessage(resolution.text);
          onActivityClosed();
          break;
        case "message":
          setErrorMessage(resolution.text);
          break;
        default: {
          const exhaustive: never = resolution;
          return exhaustive;
        }
      }
    } finally {
      inFlight.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} closeDisabled={isSubmitting} labelledBy={titleId}>
      <ModalConfirmation
        icon={UserMinus}
        tone="danger"
        titleId={titleId}
        title="Cancelar inscrição"
        description="Você está prestes a cancelar sua inscrição em:"
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              rounded
              disabled={isSubmitting}
              onClick={onClose}
            >
              Manter inscrição
            </Button>
            <Button
              variant="danger"
              size="md"
              rounded
              disabled={isSubmitting}
              onClick={handleConfirm}
            >
              {isSubmitting ? "Cancelando..." : "Cancelar inscrição"}
            </Button>
          </>
        }
      >
        <ActionSummary action={action} />
        <ModalNotice>
          Ao confirmar, a vaga é liberada de imediato e pode ser ocupada por
          outra pessoa.
        </ModalNotice>

        {errorMessage && (
          <div
            role="alert"
            className="w-full border border-red-200 bg-red-50 rounded-xl px-5 py-4 text-sm text-left text-red-800"
          >
            {errorMessage}
          </div>
        )}
      </ModalConfirmation>
    </Modal>
  );
}
