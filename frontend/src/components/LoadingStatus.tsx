interface LoadingStatusProps {
  message: string;
  isLoading?: boolean;
}

/**
 * Announces a loading to screen readers while its skeleton is shown. Keep it
 * outside the region marked aria-busy, which screen readers do not announce,
 * and mounted across loads where the screen allows: a live region inserted
 * together with its text is often not announced at all.
 */
export function LoadingStatus({
  message,
  isLoading = true,
}: LoadingStatusProps) {
  return (
    <p role="status" className="sr-only">
      {isLoading ? message : ""}
    </p>
  );
}
