import { useId } from "react";
import { AlertCircle } from "lucide-react";
import { Button } from "../../../components/Button";
import {
  Modal,
  ModalConfirmation,
  ModalNotice,
} from "../../../components/Modal";
import { ACTION_FORMAT_LABELS } from "../../dashboard/constants";

interface ConfirmFormatModalProps {
  isOpen: boolean;
  isLoading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmFormatModal({
  isOpen,
  isLoading = false,
  onConfirm,
  onClose,
}: ConfirmFormatModalProps) {
  const titleId = useId();

  if (!isOpen) return null;

  return (
    <Modal onClose={onClose} closeDisabled={isLoading} labelledBy={titleId}>
      <ModalConfirmation
        icon={AlertCircle}
        tone="danger"
        titleId={titleId}
        title="Confirmar alteração"
        description={
          <>
            Você está prestes a alterar o formato da ação para{" "}
            <span className="font-semibold text-gray-800">
              {ACTION_FORMAT_LABELS.ONLINE}
            </span>
            .
          </>
        }
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onClose}
              disabled={isLoading}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={onConfirm}
              disabled={isLoading}
            >
              {isLoading ? "Salvando..." : "Confirmar"}
            </Button>
          </>
        }
      >
        <ModalNotice>
          Ao confirmar, você está ciente de que os dados de endereço
          anteriormente associados a esta ação serão excluídos.
        </ModalNotice>
      </ModalConfirmation>
    </Modal>
  );
}
