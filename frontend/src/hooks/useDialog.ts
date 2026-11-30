import { useEffect, useEffectEvent, useRef } from "react";

interface UseDialogOptions {
  onClose: () => void;
  closeDisabled?: boolean;
  getFallbackFocus?: () => HTMLElement | null;
}

// Open dialogs in mount order. Every dialog listens to Escape on window, so
// without this a nested dialog (e.g. "Descartar esta ação?" over the create
// form) would close together with the one underneath it.
const openDialogs: symbol[] = [];
// Body overflow from before the first dialog opened. Restoring it only when
// the last dialog closes keeps nested dialogs that unmount together, in any
// order, from leaving the page locked.
let overflowBeforeDialogs = "";

export function useDialog({
  onClose,
  closeDisabled = false,
  getFallbackFocus,
}: UseDialogOptions) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const tokenRef = useRef<symbol | null>(null);

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;

    const isTopmost = openDialogs[openDialogs.length - 1] === tokenRef.current;
    if (isTopmost && !closeDisabled) {
      onClose();
    }
  });

  const restoreFocus = useEffectEvent(
    (previousActiveElement: Element | null) => {
      if (previousActiveElement instanceof HTMLElement) {
        if (previousActiveElement.isConnected) {
          previousActiveElement.focus();
        } else if (getFallbackFocus) {
          const fallback = getFallbackFocus();
          fallback?.focus();
        }
      }
    },
  );

  useEffect(() => {
    const token = Symbol("dialog");
    tokenRef.current = token;
    if (openDialogs.length === 0) {
      overflowBeforeDialogs = document.body.style.overflow;
    }
    openDialogs.push(token);

    const previousActiveElement = document.activeElement;
    document.body.style.overflow = "hidden";

    window.addEventListener("keydown", handleKeyDown);

    const frame = requestAnimationFrame(() => {
      // The user may already have clicked into a field before this frame
      // runs; moving focus then would send their typing to another element.
      if (dialogRef.current?.contains(document.activeElement)) return;

      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      firstFocusable?.focus();
    });

    return () => {
      openDialogs.splice(openDialogs.indexOf(token), 1);
      cancelAnimationFrame(frame);
      if (openDialogs.length === 0) {
        document.body.style.overflow = overflowBeforeDialogs;
      }
      window.removeEventListener("keydown", handleKeyDown);
      restoreFocus(previousActiveElement);
    };
  }, []);

  return dialogRef;
}
