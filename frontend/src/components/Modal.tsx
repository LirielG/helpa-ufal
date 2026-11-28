import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, type LucideIcon } from "lucide-react";
import { useDialog } from "@/hooks/useDialog";

const WIDTHS = {
  md: "max-w-md",
  wide: "max-w-2xl",
} as const;

interface ModalProps {
  /** Called on Escape, on a click on the overlay and by the modal's own buttons. */
  onClose: () => void;
  /** Blocks Escape and the overlay while the modal is submitting. */
  closeDisabled?: boolean;
  size?: keyof typeof WIDTHS;
  /** Id of the element holding the modal's title. */
  labelledBy: string;
  getFallbackFocus?: () => HTMLElement | null;
  children: ReactNode;
}

/**
 * Overlay and panel shared by every modal. The panel never grows taller than
 * the viewport: content placed in `ModalBody` (or `ModalConfirmation`)
 * scrolls while `ModalHeader` stays in place.
 */
export function Modal({
  onClose,
  closeDisabled = false,
  size = "md",
  labelledBy,
  getFallbackFocus,
  children,
}: ModalProps) {
  const dialogRef = useDialog({ onClose, closeDisabled, getFallbackFocus });

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Fechar modal"
        tabIndex={-1}
        className="absolute inset-0 bg-black/50 cursor-pointer"
        onClick={closeDisabled ? undefined : onClose}
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={`relative w-full ${WIDTHS[size]} max-h-[calc(100dvh-2rem)] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface ModalHeaderProps {
  titleId: string;
  title: ReactNode;
  /** Extra line under the title, such as the current step. */
  children?: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
}

/** Header of the form layout: title on the left, close button on the right. */
export function ModalHeader({
  titleId,
  title,
  children,
  onClose,
  closeDisabled = false,
}: ModalHeaderProps) {
  return (
    <div className="shrink-0 flex items-start justify-between gap-4 px-5 pt-6 pb-4 border-b border-gray-100 md:px-8 md:pt-7">
      <div>
        <h2 id={titleId} className="text-xl font-bold text-[#0A2540]">
          {title}
        </h2>
        {children}
      </div>
      <button
        type="button"
        onClick={onClose}
        disabled={closeDisabled}
        aria-label="Fechar"
        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <X className="size-5" />
      </button>
    </div>
  );
}

interface ModalBodyProps {
  children: ReactNode;
  className?: string;
}

/** Scrollable region of the form layout. */
export function ModalBody({ children, className = "" }: ModalBodyProps) {
  return (
    <div className={`min-h-0 flex-1 overflow-y-auto ${className}`}>
      {children}
    </div>
  );
}

const TONES = {
  danger: "bg-red-100 text-red-700",
  neutral: "bg-blue-100 text-blue-600",
  success: "bg-green-100 text-green-700",
} as const;

interface ModalConfirmationProps {
  icon: LucideIcon;
  tone: keyof typeof TONES;
  titleId: string;
  title: ReactNode;
  description?: ReactNode;
  /** Content between the text and the buttons: summaries, notices, fields. */
  children?: ReactNode;
  /** Buttons, laid out side by side with equal widths. */
  actions: ReactNode;
}

/** Centered confirmation layout, without a close button. */
export function ModalConfirmation({
  icon: Icon,
  tone,
  titleId,
  title,
  description,
  children,
  actions,
}: ModalConfirmationProps) {
  return (
    <div className="min-h-0 overflow-y-auto px-8 py-8 flex flex-col items-center gap-5 text-center">
      <div
        className={`size-14 shrink-0 rounded-full flex items-center justify-center ${TONES[tone]}`}
      >
        <Icon className="size-7" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h2 id={titleId} className="text-xl font-bold text-[#0A2540]">
          {title}
        </h2>
        {description && (
          <p className="text-sm text-gray-600 leading-relaxed">{description}</p>
        )}
      </div>
      {children}
      <div className="flex gap-3 w-full [&>*]:flex-1">{actions}</div>
    </div>
  );
}

interface ModalNoticeProps {
  children: ReactNode;
}

/** Yellow warning box used by the confirmation modals. */
export function ModalNotice({ children }: ModalNoticeProps) {
  return (
    <div className="w-full border border-yellow-300 bg-yellow-50 rounded-xl px-5 py-4 text-sm text-left text-yellow-800">
      <span className="font-semibold">Atenção: </span>
      {children}
    </div>
  );
}
