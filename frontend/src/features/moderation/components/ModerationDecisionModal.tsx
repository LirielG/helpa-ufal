import { useId, useRef, useState } from "react";
import { ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/Button";
import { Modal, ModalConfirmation } from "@/components/Modal";
import { Textarea } from "@/components/Textarea";
import type {
  ModerationDecision,
  ModerationVerdict,
  ReportedActivity,
} from "@/services/contracts/moderation";
import { createModerationDecision } from "../services";
import { resolveModerationDecisionError } from "../errors";

export const JUSTIFICATION_MAX_LENGTH = 500;

interface ModerationDecisionModalProps {
  item: ReportedActivity;
  verdict: ModerationVerdict;
  onClose: () => void;
  onDecided: (decision: ModerationDecision) => void;
  /** The server no longer matches the queue; `message` says why. */
  onStale: (message: string) => void;
  /** Receives focus on close when the button that opened the modal is gone. */
  getFallbackFocus?: () => HTMLElement | null;
}

function keepDescription(openCount: number): string {
  return openCount === 1
    ? "A denúncia aberta será encerrada sem alterar a ação."
    : `As ${openCount} denúncias abertas serão encerradas sem alterar a ação.`;
}

export function ModerationDecisionModal({
  item,
  verdict,
  onClose,
  onDecided,
  onStale,
  getFallbackFocus,
}: ModerationDecisionModalProps) {
  const titleId = useId();
  const [justification, setJustification] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{
    text: string;
    canRetry: boolean;
  } | null>(null);
  // State alone lets a second click of a double click through before the
  // re-render disables the button.
  const inFlight = useRef(false);

  const isRemoval = verdict === "UPHELD";
  const trimmed = justification.trim();
  const isBlocked = submitError !== null && !submitError.canRetry;

  const handleConfirm = async () => {
    if (inFlight.current || trimmed.length === 0) return;

    inFlight.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const decision = await createModerationDecision(item.activity.id, {
        verdict,
        justification: trimmed,
        reportIds: item.openReports.map((report) => report.id),
      });
      onDecided(decision);
    } catch (error) {
      const resolution = resolveModerationDecisionError(error);

      switch (resolution.kind) {
        case "sessionExpired":
          break;
        case "stale":
          onStale(resolution.text);
          break;
        case "message":
          setSubmitError({
            text: resolution.text,
            canRetry: resolution.canRetry,
          });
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
    <Modal
      onClose={onClose}
      closeDisabled={isSubmitting}
      labelledBy={titleId}
      getFallbackFocus={getFallbackFocus}
    >
      <ModalConfirmation
        icon={isRemoval ? Trash2 : ShieldCheck}
        tone={isRemoval ? "danger" : "neutral"}
        titleId={titleId}
        title={isRemoval ? "Remover ação" : "Manter ação publicada"}
        description={
          isRemoval
            ? "A ação deixa de aparecer para o público e as inscrições ativas são canceladas. Certificados já emitidos continuam válidos. Esta decisão não pode ser desfeita."
            : keepDescription(item.openReports.length)
        }
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Voltar
            </Button>
            <Button
              type="button"
              variant={isRemoval ? "danger" : "primary"}
              size="md"
              onClick={handleConfirm}
              disabled={isSubmitting || isBlocked || trimmed.length === 0}
            >
              {isSubmitting
                ? "Registrando..."
                : isRemoval
                  ? "Remover ação"
                  : "Manter ação"}
            </Button>
          </>
        }
      >
        <p className="w-full text-left text-sm font-semibold text-[#0A2540]">
          {item.activity.title}
        </p>

        <div className="w-full text-left">
          <Textarea
            label="Justificativa"
            rows={4}
            required
            maxLength={JUSTIFICATION_MAX_LENGTH}
            value={justification}
            disabled={isSubmitting}
            helperText={
              isRemoval ? "O autor da ação verá esta justificativa." : undefined
            }
            onChange={(event) => {
              setJustification(event.target.value);
              if (submitError?.canRetry) setSubmitError(null);
            }}
          />
        </div>

        {submitError && (
          <div
            role="alert"
            className="w-full border border-red-200 bg-red-50 rounded-xl px-5 py-4 text-sm text-left text-red-800"
          >
            {submitError.text}
          </div>
        )}
      </ModalConfirmation>
    </Modal>
  );
}
