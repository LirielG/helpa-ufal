import { useId } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/Button";
import { Modal, ModalConfirmation, ModalNotice } from "@/components/Modal";

type DeleteActionModalProps = {
  isLoading?: boolean;
  errorMessage?: string | null;
  onConfirmDelete: () => void;
  onClose: () => void;
};

export function DeleteActionModal({
  isLoading = false,
  errorMessage,
  onConfirmDelete,
  onClose,
}: DeleteActionModalProps) {
  const titleId = useId();

  return (
    <Modal onClose={onClose} closeDisabled={isLoading} labelledBy={titleId}>
      <ModalConfirmation
        icon={Trash2}
        tone="danger"
        titleId={titleId}
        title="Confirmar exclusão"
        description="Você tem certeza que gostaria de excluir esta ação?"
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={isLoading}
            >
              Não
            </Button>
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={onConfirmDelete}
              disabled={isLoading}
            >
              {isLoading ? "Excluindo..." : "Sim"}
            </Button>
          </>
        }
      >
        <ModalNotice>
          Ao confirmar, você está ciente que a ação será completamente excluída
          e não terá como recorrer.
          <span className="block mt-2">
            Excluir não é o mesmo que cancelar: uma ação cancelada continua
            visível no feed, mas uma ação excluída deixa de existir para todos,
            inclusive para os inscritos.
          </span>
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
