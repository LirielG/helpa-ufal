import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle } from "lucide-react";
import { Alert, Button, Textarea } from "../../components";
import {
  ACTIVITY_REMOVED_MESSAGE,
  ApiError,
  isActivityRemoved,
} from "../../services/apiError";
import { toast } from "react-toastify";
import { Modal, ModalBody, ModalHeader } from "../../components/Modal";
import { REPORT_REASONS } from "./constants/reportReasons";
import {
  REPORT_DESCRIPTION_MAX_LENGTH,
  reportSchema,
  type ReportFormValues,
} from "./schemas/reportSchema";
import { reportAction } from "./services";
import { getReportErrorMessage, isRetryableReportError } from "./errors";

type ReportActionModalProps = {
  open: boolean;
  actionId: string;
  onClose: () => void;
  /** Called once the API holds a report from this user: on 201, and on 409. */
  onReported?: () => void;
  /** The API refused with 410: the toast is shown; the caller reloads its data. */
  onRemovedByModeration?: () => void;
};

type SubmitError = {
  message: string;
  canRetry: boolean;
};

const UNEXPECTED_ERROR_MESSAGE =
  "Não foi possível registrar a denúncia. Tente novamente.";

/**
 * Mounting the dialog only while open means closing it discards the form, the
 * success step and any error, so reopening always starts clean.
 */
export function ReportActionModal({ open, ...props }: ReportActionModalProps) {
  return open ? <ReportActionDialog {...props} /> : null;
}

function ReportActionDialog({
  actionId,
  onClose,
  onReported,
  onRemovedByModeration,
}: Omit<ReportActionModalProps, "open">) {
  const [step, setStep] = useState<"form" | "success">("form");
  const [submitError, setSubmitError] = useState<SubmitError | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // State updates land after the next render, so a fast double click would
  // still see isSubmitting as false; the ref closes that window.
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      description: "",
    },
    mode: "onChange",
  });

  const submitForm = async ({ category, description }: ReportFormValues) => {
    if (submittingRef.current) return;

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // The API rejects an empty description, so a blank one is left out.
      await reportAction(actionId, {
        category,
        ...(description ? { description } : {}),
      });
      setStep("success");
      onReported?.();
    } catch (error) {
      if (!(error instanceof ApiError)) {
        setSubmitError({ message: UNEXPECTED_ERROR_MESSAGE, canRetry: true });
        return;
      }

      if (isActivityRemoved(error)) {
        toast.error(ACTIVITY_REMOVED_MESSAGE);
        onRemovedByModeration?.();
        onClose();
        return;
      }

      if (error.status === 409) {
        onReported?.();
      }

      const message = getReportErrorMessage(error);
      if (message !== null) {
        setSubmitError({ message, canRetry: isRetryableReportError(error) });
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const isBlocked = submitError !== null && !submitError.canRetry;

  return (
    <Modal
      onClose={onClose}
      closeDisabled={isSubmitting}
      size="wide"
      labelledBy="report-modal-title"
    >
      <ModalHeader
        titleId="report-modal-title"
        title="Denúncia de Ação"
        onClose={onClose}
        closeDisabled={isSubmitting}
      />

      {step === "success" ? (
        <ModalBody className="flex flex-col items-center gap-4 px-6 py-8 text-center">
          <CheckCircle className="size-12 text-green-600" aria-hidden="true" />
          <div>
            <p className="text-xl font-semibold text-gray-900">
              Denúncia registrada
            </p>
            <p className="mt-1 text-sm text-gray-500">
              Obrigado por avisar. A equipe vai analisar a ação.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="rounded-full px-8 py-3"
            onClick={onClose}
          >
            Fechar
          </Button>
        </ModalBody>
      ) : (
        <form
          onSubmit={(event) => handleSubmit(submitForm)(event)}
          className="min-h-0 flex-1 flex flex-col"
        >
          <ModalBody className="space-y-6 px-5 py-6 md:px-8">
            {submitError ? (
              <Alert type="error" message={submitError.message} />
            ) : null}

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-gray-900">
                Qual o motivo da denúncia?
              </legend>

              <div className="space-y-2">
                {REPORT_REASONS.map((reason) => (
                  <label
                    key={reason.value}
                    className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1 text-sm text-gray-700 transition hover:bg-gray-50"
                  >
                    <input
                      type="radio"
                      value={reason.value}
                      className="size-4 cursor-pointer accent-[#072C59]"
                      {...register("category")}
                    />
                    {reason.label}
                  </label>
                ))}
              </div>

              {errors.category?.message ? (
                <p className="text-sm text-red-500">
                  {errors.category.message}
                </p>
              ) : null}
            </fieldset>

            <Textarea
              label="Descreva o motivo (opcional)"
              placeholder="Digite aqui o motivo do qual está denunciando a ação"
              rows={5}
              maxLength={REPORT_DESCRIPTION_MAX_LENGTH}
              error={errors.description?.message}
              {...register("description")}
            />
          </ModalBody>

          <div className="shrink-0 flex gap-3 px-5 py-4 border-t border-gray-100 md:px-8">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="flex-1 rounded-full px-8 py-3"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="flex-1 rounded-full px-8 py-3"
              isLoading={isSubmitting}
              disabled={!isValid || isSubmitting || isBlocked}
            >
              {submitError?.canRetry ? "Tentar novamente" : "Denunciar"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
